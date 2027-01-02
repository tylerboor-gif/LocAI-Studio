// v6.9 session 2 — uses what is new on TIA's iPhone app (src/pocket/) in headless Chromium (./browser.mjs), served as the launcher serves it on the
// real TIA Link (./rig.mjs) with the pretend LocAI window behind it (./window.mjs): who by pictures or video, the mode button, Add image, Redo with what
// a thing was made from, and the Gallery's Add. Prints what it saw as one line of JSON. Run by tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx, which
// gives it a file: the real composer contract and what to pick from it. Its passes run side by side, each against a pretend Mac of its own. With
// POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, errors, exe, pause } from './browser.mjs';
import { VIEWS, asked, attrs, body, buds, cameraJpeg, files, frame, has, lacks, look as lookInto, S, slide, spot, tap, type, watched as watchedInto, words } from './helpers.mjs';

const say = o => { console.log(JSON.stringify(o)); };
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const K = JSON.parse(readFileSync(process.argv[2], 'utf8')), P = K.plan;
const out = {}, looks = {}, csp = [], uploads = [], shots = [];
const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-modes-'));
const look = (p, name) => lookInto(looks, p, name), watched = (b, rig) => watchedInto({ csp, uploads, shots }, b, rig), jpeg = (p, name, w, h) => cameraJpeg(p, join(dir, name), w, h);

async function step(name, fn, page) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 700) }; await page?.()?.shot(`stuck-${name}`).catch(() => {}); } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t, out[name]?.error ?? ''); }

/* ── what stands on the screen ── */
const LIB = '.stagehost input[type=file]:not([capture])';
const toGenerate = async p => { await tap(p, '.side.l'); await p.screen('generate'); };
const toGallery = async p => { await tap(p, '.barend .pill'); await p.screen('gallery'); };
const drops = async p => { await frame(p); return (await attrs(p, '.drop:not(.gone)', 'data-st')).map(x => x.slice(2)).sort(); };
/** The mode as the button says it and as the header says it, the seat, and the strip. */
const now = async p => { await frame(p); return p.eval(() => ({ mode: document.querySelector('.how .mode b')?.textContent ?? null, caption: document.querySelector('.wtop .mid span')?.textContent ?? null, seat: document.querySelector('.cz .seat b')?.textContent ?? null, atts: document.querySelectorAll('.cz .att').length, shown: [...document.querySelectorAll('.cz .att img')].map(i => i.src), text: document.querySelector('.cz textarea')?.value ?? null })); };
/** "Add image", if it can be seen. */
const addp = p => p.eval(() => { const e = document.querySelector('.how .addp'); return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' ? e.innerText.trim() || e.getAttribute('aria-label') : null; });
const strip = (p, n) => p.until(`${n} in the strip`, k => document.querySelectorAll('.cz .att').length === k && [...document.querySelectorAll('.cz .att img')].every(i => i.complete && i.naturalWidth > 0), [n]);
const said = p => p.eval(() => document.body.innerText.replace(/\s+/g, ' '));
const shutPanel = async p => { await tap(p, S('close')); await lacks(p, '.panel'); };
const model = async (p, id) => { await tap(p, '.seat'); await has(p, S(`model:${id}`)); await tap(p, S(`model:${id}`)); await lacks(p, '.panel'); await frame(p); };
const openMenu = async p => { await tap(p, S('mode')); await has(p, '[data-st^="mode:"]'); await frame(p); };
const mode = async (p, m) => { await openMenu(p); await tap(p, S(`mode:${m}`)); };
/** A file put on the hidden input his button opens; says whether the button asked that input. */
async function choose(p, css, path) {
  await p.eval(c => { const i = document.querySelector(c); window.__opened = 0; if (!i.__told) { i.__told = true; i.addEventListener('click', () => { window.__opened++; }); } }, LIB);
  await tap(p, css); const opened = await p.eval(() => window.__opened); await files(p, LIB, path); return opened;
}
const addOne = async (p, name, n) => { await choose(p, '.how .addp', await jpeg(p, name)); await strip(p, n); };

/* ── who, the mode button and Add image ── */
async function composePass(b, rig) {
  let p; const page = () => p;
  await step('who', async () => {
    p = await watched(b, rig); await toGenerate(p); await has(p, '.drop');
    const all = await drops(p);
    await tap(p, S('kind:video')); await p.until('Video pressed', () => document.querySelector('[data-st="kind:video"]')?.getAttribute('aria-pressed') === 'true'); await pause(200); const video = await drops(p);
    await tap(p, S('kind:video')); await pause(200); const again = await drops(p);
    await tap(p, S('kind:image')); await pause(200); const pictures = await drops(p);
    await tap(p, S('kind:image')); await pause(200); const again2 = await drops(p);
    await tap(p, S('kind:video')); await pause(200); await tap(p, S(`p:${P.film.provider}`)); await has(p, '.cz textarea');
    return { all, video, again, pictures, again2, seated: await now(p) };
  }, page);
  await step('photo', async () => {
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await has(p, S('library'));
    const opened = await choose(p, S('library'), await jpeg(p, 'first.jpg')); await has(p, S('drop')); await pause(300);
    const kept = await drops(p), ask = await p.text('.ask.on'), chip = await p.text('[data-st="drop"]'), made = asked(rig.win, 'make').length;
    await tap(p, S('kind:image')); await pause(250); const pictures = await drops(p); await tap(p, S('kind:image')); await pause(250);
    await tap(p, S('kind:video')); await pause(250); const videos = await drops(p); await tap(p, S('kind:video')); await pause(250);
    await tap(p, S(`p:${P.photo.provider}`)); await has(p, '.cz textarea'); await strip(p, 1);
    const seat = await now(p);
    return { opened, kept, ask, chip, pictures, videos, seat, made };
  }, page);
  await step('modes', async () => {
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await tap(p, S(`p:${P.pair.provider}`)); await has(p, '.cz textarea'); await model(p, P.pair.image);
    const image0 = await now(p); await addOne(p, 'a.jpg', 1); const image1 = await now(p); await addOne(p, 'b.jpg', 2); const image2 = await now(p);
    await model(p, P.pair.video); await strip(p, 1); const video1 = await now(p); const trimmed = /left out/.test(await said(p));
    await tap(p, S('un:0')); await strip(p, 0); const video0 = await now(p);
    return { image0, image1, image2, video1, video0, trimmed };
  }, page);
  await step('menu', async () => {
    await model(p, P.pair.image); await openMenu(p);
    const rows = await p.eval(() => [...document.querySelectorAll('[data-st^="mode:"]')].map(e => ({ mode: e.dataset.st.slice(5), name: e.querySelector('b').textContent.trim(), line: e.querySelector('small')?.textContent ?? '', on: e.getAttribute('aria-pressed') === 'true' })));
    await tap(p, S('mode:text-to-video')); await lacks(p, '.panel'); const toFilm = await now(p);
    await mode(p, 'image-to-image'); await p.until('Bring a picture in', () => /Bring a picture in/.test(document.querySelector('.panel header b')?.textContent ?? '')); await frame(p);
    const bring = { panel: (await words(p, '.panel header b'))[0], ...await now(p), buttons: await attrs(p, '.panel .opt', 'data-st') };
    await shutPanel(p); await addOne(p, 'c.jpg', 1); const withOne = await now(p);
    await mode(p, 'text-to-image'); await strip(p, 0); await lacks(p, '.panel'); const emptied = { ...await now(p), told: /picture was taken out/i.test(await said(p)) };
    return { rows, toFilm, bring, withOne, emptied, made: asked(rig.win, 'make').length };
  }, page);
  await step('nobody', async () => {
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await tap(p, S(`p:${P.noVideo.provider}`)); await has(p, '.cz textarea'); await openMenu(p);
    const row = await p.eval(() => document.querySelector('[data-st="mode:text-to-video"] small')?.textContent ?? '');
    await tap(p, S('mode:text-to-video')); await has(p, '.drop'); await pause(250);
    return { row, drops: await drops(p), ask: await p.text('.ask.on') };
  }, page);
  await step('add', async () => {
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await tap(p, S(`p:${P.few.provider}`)); await has(p, '.cz textarea'); await model(p, P.few.model);
    const seen = [await addp(p)];
    for (let i = 1; i <= P.few.max; i++) { await addOne(p, `few${i}.jpg`, i); await frame(p); seen.push(await addp(p)); }
    await tap(p, S('un:0')); await strip(p, P.few.max - 1); const back = await addp(p);
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await tap(p, S(`p:${P.none.provider}`)); await has(p, '.cz textarea'); await model(p, P.none.model);
    return { seen, back, none: await addp(p), noneNow: await now(p) };
  }, page);
}

/* ── Redo, with what it was made from ── */
const wall = p => has(p, '.tile.seen');
const openOne = async (p, id) => { await tap(p, `[data-gal="open:${id}"]`); await has(p, '.gbig.on'); await has(p, `[data-gal="redo:${id}"]`); await frame(p); };
const thumbOf = (p, id) => p.eval(i => document.querySelector(`.tile[data-gal="open:${i}"] img`)?.src ?? null, id);
/** From Generate (or wherever Redo landed) back to the wall. */
const toWall = async p => { await toGallery(p); await wall(p); await frame(p); };
const landed = async p => { await p.screen('generate'); await has(p, '.cz textarea'); await frame(p); };
const redo = async (p, id) => { await openOne(p, id); await tap(p, `[data-gal="redo:${id}"]`); };
const what = async p => ({ ...await now(p), pictures: (await attrs(p, '.cell.made', 'data-st')).length, buds: await buds(p), move: (await attrs(p, '[data-st=move]', 'data-st')).length, edit: (await attrs(p, '[data-st=edit]', 'data-st')).length });
async function redoPass(b, rig, win) {
  let p; const page = () => p, makes = () => asked(win, 'make').length;
  await step('redo', async () => {
    p = await watched(b, rig); await toGenerate(p); await toWall(p);
    const thumb = await thumbOf(p, 'two'), before = makes();
    await redo(p, 'two'); await landed(p); await strip(p, 2); const first = await what(p);
    await tap(p, S('ctl:shape')); await has(p, '[data-st^="set:shape:"]');
    const other = await p.eval(() => [...document.querySelectorAll('[data-st^="set:shape:"]')].find(e => e.getAttribute('aria-pressed') !== 'true' && /:\d+:\d+$/.test(e.dataset.st)).dataset.st);
    await tap(p, S(other)); await lacks(p, '.panel'); await frame(p); const changed = await what(p); changed.shape = other.split(':').slice(2).join(':');
    await tap(p, S('edit')); await strip(p, 1); const edit = await what(p); edit.thumb = edit.shown[0] === thumb;
    const sent = makes() - before;
    await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2); await type(p, '.cz textarea', 'Make it night'); await tap(p, S('edit')); await strip(p, 1); const over = await now(p);
    await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2);
    await mode(p, 'image-to-video'); await strip(p, 1); const several = { ...await now(p), told: /starts from one picture, so the others were left out/.test(await said(p)) };
    await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2);
    await tap(p, S('move')); await strip(p, 1); await p.until('a video', () => /Video/.test(document.querySelector('.how .mode b')?.textContent ?? '')); const move = await what(p); move.thumb = move.shown[0] === thumb;
    return { first, changed, edit, over, several, move, sent, sentAfter: makes() - before };
  }, page);
  await step('clip', async () => {
    await toWall(p); await openOne(p, 'clip'); const caption = (await words(p, '.gcap'))[0];
    await tap(p, '[data-gal="redo:clip"]'); await landed(p); const opened = await what(p);
    await toWall(p); const at = await p.until('to hold the clip', (f, c) => (0, eval)(`(${f})`)(c, 0), [String(spot), '[data-gal="open:clip"]']);
    await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await pause(600); await p.mouse('mouseReleased', at); await has(p, '[data-gal="redo:clip"]');
    // Away, so that what lands cannot be what was there.
    const big = await p.eval(() => !!document.querySelector('.gbig.on'));
    await pause(100); await tap(p, '[data-gal="redo:clip"]'); await landed(p); const held = await what(p);
    return { caption, opened, held, big };
  }, page);
  await step('retired', async () => {
    await toWall(p); const before = makes(); await redo(p, 'gone'); await p.screen('generate'); await has(p, '.drop'); await pause(300);
    const who = { ask: await p.text('.ask.on'), drops: await drops(p), chip: await p.text('[data-st="drop"]') };
    await tap(p, S(`p:${P.photo.provider}`)); await has(p, '.cz textarea'); await strip(p, 2);
    return { who, after: await now(p), sent: makes() - before };
  }, page);
  await step('send', async () => {
    await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2);
    const before = makes(), ups = uploads.filter(u => u.rig === rig.url).length, looked = shots.filter(u => u === rig.url).length;
    await tap(p, S('send')); await p.until('it is made', () => !!document.querySelector('.cell.made') && !document.querySelector('.lobe[data-st=stop]:not([aria-hidden=true])') && !!document.querySelector('[data-st="keep"]'));
    const made = asked(win, 'make')[before]?.body.request;
    const uploaded = uploads.filter(u => u.rig === rig.url).length - ups, looked2 = shots.filter(u => u === rig.url).length - looked;
    await frame(p); const after = (await now(p)).text; await tap(p, S('edit')); await strip(p, 1); const edited = (await now(p)).text;
    return { after, edited, makes: makes() - before, sources: made?.sources, prompt: made?.prompt, uploads: uploaded, looks: looked2 };
  }, page);
}

/* ── the Gallery's Add ── */
const addPill = p => p.eval(() => { const b = document.querySelector('[data-add]'); return b ? { disabled: b.disabled, label: b.getAttribute('aria-label') } : null; });
const SHEET_IN = '.addsheet input[type=file]:not([capture])';
const sheet = p => p.eval(() => { const s = document.querySelector('.addsheet'); if (!s) return null; const img = s.querySelector('.addpic'); return { at: s.dataset.at, title: s.querySelector('h2').textContent, pic: img?.src ?? null, note: s.querySelector('textarea')?.value ?? null, error: s.querySelector('.error')?.innerText.trim() ?? null, said: s.innerText.replace(/\s+/g, ' ') }; });
const openSheet = async p => { await tap(p, '[data-add]'); await has(p, '.addsheet'); await pause(250); };
const put = async (p, path) => { await files(p, SHEET_IN, path); await p.until('the picture in the sheet', () => { const i = document.querySelector('.addsheet .addpic'); return !!i && i.complete && i.naturalWidth > 0; }); await pause(100); };
const shutSheet = async p => { await tap(p, '.addhead .quiet'); await lacks(p, '.addsheet'); };
const button = 'button.act:not(.alt)';
const wallFirst = p => p.eval(() => [...document.querySelectorAll('.tile')].map(e => { const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(e.style.transform); return { id: e.dataset.gal.slice(5), x: +m[1], y: +m[2] }; }).sort((a, b) => a.y - b.y || a.x - b.x)[0]?.id ?? null);
const later = () => { let done; const q = new Promise(r => { done = r; }); return [q, done]; };
async function addPass(b, rig, win) {
  let p; const page = () => p;
  await step('gallery', async () => {
    p = await watched(b, rig); await toGenerate(p); await toWall(p);
    const open = await addPill(p);
    await openSheet(p); const empty = await sheet(p);
    await put(p, await jpeg(p, 'big.jpg', 4000, 3000)); await type(p, '.addsheet textarea', 'The porch, last summer'); const chosen = await sheet(p);
    const [held, release] = later(); win.wait['gallery.add'] = held;
    await tap(p, `.addsheet ${button}`); await p.until('the Mac is filing', () => document.querySelector('.addsheet')?.dataset.at === 'filing'); await pause(300);
    const waiting = { ...await sheet(p), added: win.added.length, askedMac: asked(win, 'gallery.add').length };
    delete win.wait['gallery.add']; release(); await p.until('done', () => document.querySelector('.addsheet')?.dataset.at === 'done'); const done = await sheet(p);
    const got = win.added.at(-1), jpg = { ...got, id: win.wall[0].id };
    await shutSheet(p); await p.until('it on the wall', id => !!document.querySelector(`.tile[data-gal="open:${id}"]`), [jpg.id]); await frame(p); await pause(200);
    return { open, empty, chosen, waiting, done, jpg, first: await wallFirst(p), count: win.added.length };
  }, page);
  await step('png', async () => {
    const path = join(dir, 'shot.png'); writeFileSync(path, Buffer.from(K.png.split(',')[1], 'base64'));
    await openSheet(p); await put(p, path); await tap(p, `.addsheet ${button}`); await p.until('done', () => document.querySelector('.addsheet')?.dataset.at === 'done');
    const got = win.added.at(-1); await shutSheet(p); return got;
  }, page);
  await step('refused', async () => {
    await openSheet(p); await put(p, await jpeg(p, 'no.jpg')); await type(p, '.addsheet textarea', 'Keep these words'); const before = await sheet(p), n = win.added.length;
    win.refuseAdd = { ok: false, code: 'refused', reason: 'Your Mac’s disk is full. Nothing was added.' };
    await tap(p, `.addsheet ${button}`); await has(p, '.addsheet .error'); await pause(200); const after = await sheet(p);
    await p.shot('w-add-refused'); win.refuseAdd = null; const added = win.added.length - n;
    await shutSheet(p); return { before, after, added };
  }, page);
  await step('lockedOut', async () => {
    win.locked = true; await tap(p, '.wtop .bar > .pill'); await p.screen('generate'); await toGallery(p); await has(p, '.wallword input'); await frame(p); const locked = await addPill(p);
    win.locked = false; await tap(p, '.wtop .bar > .pill'); await p.screen('generate'); await toGallery(p); await wall(p);
    const again = await addPill(p);
    win.shut(); await has(p, '.banner'); await frame(p); const asleep = await addPill(p);
    await win.reopen(); await lacks(p, '.banner'); await p.until('it can be pressed again', () => !document.querySelector('[data-add]').disabled);
    return { locked, again, asleep, back: await addPill(p) };
  }, page);
}

/* ── the row of settings ── */
/** Waits until the composer and what rides on it have stopped moving. */
async function still(p) {
  const at = () => p.eval(() => JSON.stringify([...document.querySelectorAll('.cz,.lobe:not([aria-hidden=true])')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })));
  // A bud that is born again waits its turn before it is placed, and stands still meanwhile.
  const placed = () => p.eval(() => [...document.querySelectorAll('.lobe:not([aria-hidden=true])')].every(e => getComputedStyle(e).visibility !== 'hidden'));
  let was = await at(); for (let i = 0; i < 40; i++) { await pause(90); const is = await at(); if (is === was && await placed()) return; was = is; }
  throw new Error('the composer never stopped moving');
}
/** The setting buds: all of them, and where the ones he can see stand against the composer. */
const rowNow = p => p.eval(() => {
  const cz = document.querySelector('.cz').getBoundingClientRect(), all = [...document.querySelectorAll('.lobe[data-st^="ctl:"]:not([aria-hidden=true])')], seen = all.filter(e => !e.classList.contains('tuck') && +getComputedStyle(e).opacity > .05).map(e => { const r = e.getBoundingClientRect(); return { id: e.dataset.st.slice(4), y: r.y + r.height / 2, l: r.left, r: r.right }; });
  const tops = [cz.top, ...[...document.querySelectorAll('.lobe[data-st^="ctl:"]:not([aria-hidden=true]):not(.tuck)')].map(e => e.getBoundingClientRect().top)];
  return { buds: all.map(e => e.dataset.st.slice(4)), tucked: all.filter(e => e.classList.contains('tuck')).map(e => e.dataset.st.slice(4)), pager: all.filter(e => e.hasAttribute('data-pager')).length, seen: seen.length, spread: seen.length ? Math.max(...seen.map(s => s.y)) - Math.min(...seen.map(s => s.y)) : 0, beyond: seen.filter(s => s.l < cz.left - 1 || s.r > cz.right + 1).map(s => `${s.id} ${Math.round(s.l)}..${Math.round(s.r)} of ${Math.round(cz.left)}..${Math.round(cz.right)}`), atts: document.querySelectorAll('.cz .att').length, body: cz.height, whole: cz.bottom - Math.min(...tops) };
});
const another = async (p, provider) => { await tap(p, '.seat'); await has(p, S('swap')); await tap(p, S('swap')); await has(p, S(`p:${provider}`)); await tap(p, S(`p:${provider}`)); await has(p, '.cz textarea'); };
const rowsPass = ([size, width, height]) => async function (b, rig, win) {
  let p; const page = () => p;
  await step(`rows ${size}`, async () => {
    p = await watched(b, rig); await p.view(width, height, 'dark'); await toGenerate(p); await has(p, '.drop'); const none = [], two = [];
    for (const [i, x] of P.rows.entries()) {
      if (i) await another(p, x.provider); else { await tap(p, S(`p:${x.provider}`)); await has(p, '.cz textarea'); }
      for (const id of x.models) { await model(p, id); await still(p); none.push({ provider: x.provider, model: id, ...await rowNow(p) }); }
    }
    for (const x of P.rows) {
      win.redoWith = { provider: x.provider, model: x.redo }; await toWall(p); await redo(p, x.item); await landed(p); await strip(p, x.brings);
      for (const id of x.models) { if (id !== x.redo) await model(p, id); else await frame(p); await still(p); two.push({ provider: x.provider, model: id, redone: id === x.redo, ...await rowNow(p) }); }
    }
    win.redoWith = null; return { none, two };
  }, page);
};
/** One finger, quickly, from a point to the left of it. */
async function finger(p, from, dx) {
  const touch = (type, k) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: k === undefined ? [] : [{ x: from.x + dx * k, y: from.y }] });
  await touch('touchStart', 0); for (const k of [.2, .4, .6, .8, 1]) await touch('touchMove', k); await touch('touchEnd');
}
/** The middle of the last bud he can see, and of the first one out of sight (with what is really on top there). */
const seenBud = p => p.eval(() => { const l = [...document.querySelectorAll('.lobe[data-pager]:not([aria-hidden=true]):not(.tuck)')], e = l[l.length - 1], r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
const tuckedDrop = p => p.eval(() => { const e = document.querySelector('.lobe.tuck:not([aria-hidden=true])'); if (!e) return null; const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y)?.closest('.lobe.tuck'); return hit ? { x, y, st: hit.dataset.st } : { missed: document.elementFromPoint(x, y)?.outerHTML.slice(0, 120) ?? null, x, y }; });
const panels = p => p.eval(() => document.querySelectorAll('.panel:not([aria-hidden=true])').length);
const screen = p => p.eval(() => document.querySelector('[data-view]')?.dataset.view);
async function slidePass(b, rig) {
  let p; const page = () => p;
  await step('slide', async () => {
    p = await watched(b, rig); await p.view(375, 812, 'dark'); await toGenerate(p); await has(p, '.drop');
    const seat = async () => { await tap(p, S(`p:${P.slider.provider}`)); await has(p, '.cz textarea'); await model(p, P.slider.model); await still(p); };
    await seat(); let large = false;
    if (!(await rowNow(p)).tucked.length) { large = true; await p.eval(() => { document.documentElement.style.fontSize = '22px'; }); await p.view(374, 812, 'dark'); await p.view(375, 812, 'dark'); await model(p, P.slider.model); await still(p); }
    const start = await rowNow(p), values = await buds(p), last = start.buds.at(-1);
    // A finger, then the next, leftward, far and fast enough to be the way back anywhere else.
    const drags = []; for (let i = 0; i < 5 && (await rowNow(p)).tucked.includes(last); i++) { await finger(p, await seenBud(p), -170); await pause(150); await still(p); drags.push({ view: await screen(p), panels: await panels(p), tucked: (await rowNow(p)).tucked }); }
    const end = await rowNow(p);
    // Back to the start with a mouse, which sends a click where it lets go: it is over the bud it took hold of.
    const at = await seenBud(p); await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); for (const k of [20, 60, 110, 170]) await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x + k, y: at.y, button: 'left', buttons: 1 }); await p.mouse('mouseReleased', { x: at.x + 170, y: at.y }); await pause(200); await still(p);
    const mouse = { view: await screen(p), panels: await panels(p), tucked: (await rowNow(p)).tucked };
    // A press that does not move, once the drag is over, is a press again.
    await tap(p, `.lobe[data-st="ctl:${mouse.tucked.includes(start.buds[0]) ? start.buds.find(x => !mouse.tucked.includes(x)) : start.buds[0]}"]`); await has(p, '.panel'); const pressed = await panels(p); await shutPanel(p); await still(p);
    // Its droplet, tapped.
    const beforeDrop = await rowNow(p), drop = await tuckedDrop(p); if (drop?.st) { await p.mouse('mouseMoved', drop); await p.mouse('mousePressed', drop); await p.mouse('mouseReleased', drop); } await pause(300); await still(p);
    const tapped = { drop, panels: await panels(p), was: beforeDrop.tucked, now: (await rowNow(p)).tucked, values: await buds(p) };
    // Focus on one out of sight.
    const want = await p.eval(() => { const l = [...document.querySelectorAll('.lobe.tuck:not([aria-hidden=true])')], e = l[0]; if (!e) return null; e.focus(); return e.dataset.st.slice(4); }); await pause(300); await still(p);
    const focused = { want, tucked: (await rowNow(p)).tucked, has: await p.eval(() => document.activeElement?.dataset.st ?? null), panels: await panels(p) };
    // The same finger on the bare stage does go back: what was asked of the row above was worth asking.
    await finger(p, { x: 330, y: 200 }, -170); await pause(300); const bare = await screen(p);
    return { large, start, values, last, drags, end, mouse, pressed, tapped, focused, bare };
  }, page);
  await step('tab', async () => {
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await p.view(375, 812, 'dark'); await toGenerate(p); await tap(p, S(`p:${P.tab.provider}`)); await has(p, '.cz textarea'); await model(p, P.tab.model); await still(p);
    const tucked = (await rowNow(p)).tucked, key = async () => { for (const type of ['keyDown', 'keyUp']) await p.cdp('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); };
    await p.eval(() => { const l = [...document.querySelectorAll('.lobe[data-st^="ctl:"]:not([aria-hidden=true]):not(.tuck)')]; l[0].focus(); });
    let got = null; for (let i = 0; i < 12 && !got; i++) { await key(); const st = await p.eval(() => document.activeElement?.dataset.st ?? null); if (st?.startsWith('ctl:') && tucked.includes(st.slice(4))) got = st.slice(4); }
    await pause(900); await still(p);
    const after = await p.eval(() => ({ has: document.activeElement?.dataset.st ?? document.activeElement?.tagName ?? null, tuck: !!document.activeElement?.classList.contains('tuck') })), stillOut = (await rowNow(p)).tucked;
    await p.enter(); await pause(500);
    return { tucked, got, after, stillOut, opened: await p.eval(() => [...document.querySelectorAll('.panel:not([aria-hidden=true]) [data-st^="set:"]')].map(e => e.dataset.st.split(':')[1])[0] ?? null) };
  }, page);
}
/* ── how tall ── */
async function tallPass(b, rig) {
  let p; const page = () => p;
  await step('tall', async () => {
    p = await watched(b, rig); await toGenerate(p); await has(p, '.drop'); await tap(p, S(`p:${P.photo.provider}`)); await has(p, '.cz textarea'); await model(p, P.tall.model); await still(p);
    const at = async () => { const seen = {}; for (const [size, w, h] of VIEWS) { await p.view(w, h, 'dark'); await frame(p); await still(p); seen[size] = await rowNow(p); } await p.view(440, 956, 'dark'); await frame(p); await still(p); return seen; };
    const none = await at(); await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2); await still(p); return { none, two: await at() };
  }, page);
}

/* ── the whole table ── */
/** The table's conversation as it stands: his questions, and under each what every seat said. */
const thread = p => p.eval(() => [...document.querySelectorAll('.chat > *')].map(e => e.matches('.me') ? { me: e.textContent } : e.matches('.them.table') ? {
  writing: e.classList.contains('writing'), total: e.querySelector(':scope > .meta')?.textContent ?? null,
  says: [...e.querySelectorAll('.say')].map(s => ({ seat: s.dataset.seat, name: s.querySelector('header b')?.textContent ?? null, model: s.querySelector('header small')?.textContent ?? null, dot: getComputedStyle(s.querySelector('.dt')).backgroundColor, now: s.classList.contains('now'), label: s.getAttribute('aria-label'), text: [...s.querySelectorAll('p')].map(x => x.textContent).join('\n'), meta: s.querySelector('.meta')?.textContent ?? '' })) } : { other: e.textContent }));
const settled = (p, n) => p.until(`${n} answers from the table`, k => { const t = [...document.querySelectorAll('.chat .them.table')]; return t.length === k && !t[k - 1].classList.contains('writing') && !!t[k - 1].querySelector(':scope > .meta') && !document.querySelector('.lobe[data-st=stop]:not([aria-hidden=true])'); }, [n]);
const bud = st => `.lobe[data-st="${st}"]`;
/** The room's row slides where it does not fit: a bud out of sight comes in when it is focused. */
const inView = async (p, css) => { await p.until(css, c => !!document.querySelector(`${c}:not([aria-hidden=true])`), [css]); await p.eval(c => { const e = document.querySelector(`${c}:not([aria-hidden=true])`); if (e.classList.contains('tuck')) e.focus(); }, css); await still(p); };
async function tablePass(b, rig, win) {
  let p; const page = () => p;
  const ask = async text => { await type(p, '.cz textarea', text); await tap(p, S('send')); };
  const sent = () => asked(win, 'ask').at(-1).body, sent_ = sent, tables = t => t.filter(x => x.says);
  const fresh = async () => { await tap(p, '.barend .pill'); await p.until('a new table', () => !document.querySelector('.chat .me')); await frame(p); };
  await step('tableSit', async () => {
    p = await watched(b, rig); win.slow = 8; await tap(p, '.side.r'); await p.screen('interact'); await tap(p, S('p:table')); await has(p, S('sit'));
    for (const s of P.table.seats) await tap(p, S(`p:${s}`));
    await p.until('three in', () => document.querySelectorAll('.drop[aria-pressed=true]').length === 3); await tap(p, S('sit')); await has(p, '.chat .none'); await still(p);
    const empty = await p.text('.chat');
    const beads = await p.eval(() => Object.fromEntries([...document.querySelectorAll('.lobe.bead[data-st^="rim:"]:not([aria-hidden=true])')].filter(e => e.querySelector('.dt')).map(e => [e.dataset.st.slice(4), getComputedStyle(e.querySelector('.dt')).backgroundColor])));
    await tap(p, bud('rim:room')); await has(p, bud('rset:preset')); await still(p);
    await inView(p, bud('rset:preset')); await tap(p, bud('rset:preset')); await has(p, '[data-st^="set:preset:"]'); const ways = (await attrs(p, '[data-st^="set:preset:"]', 'data-st')).map(x => x.slice(11));
    await tap(p, S(`set:preset:${P.table.preset}`)); await still(p); await shutPanel(p); await still(p);
    await inView(p, bud('rset:rounds')); await tap(p, bud('rset:rounds')); await has(p, '[data-st^="set:rounds:"]'); await tap(p, S(`set:rounds:${P.table.rounds}`)); await still(p); await shutPanel(p); await still(p);
    await inView(p, bud('rset:target')); await tap(p, bud('rset:target')); await has(p, 'input[aria-label="Spend target"]'); await slide(p, 'Spend target', P.table.target); await still(p); await shutPanel(p); await still(p);
    await inView(p, bud('flip:hard')); await tap(p, bud('flip:hard')); await still(p); await tap(p, bud('rim:room')); await still(p);
    return { empty, beads, ways };
  }, page);
  await step('tableAsk', async () => {
    win.holdAt = 1; await ask('Which of the two weeks is better?');
    await p.until('the second speaking', () => (document.querySelectorAll('.chat .say')[1]?.querySelector('p:not(.soft)')?.textContent ?? '').split(' ').length > 2); await pause(150); await still(p);
    const during = { thread: await thread(p), bud: await p.text(bud('stop')) };
    await look(p, 'table-speaking');
    win.holdAt = null; await settled(p, 1); await still(p);
    const first = sent(), after = await thread(p);
    await ask('And if it rains?'); await settled(p, 2); const second = { sent: sent(), thread: await thread(p) };
    await fresh(); const empty = await p.text('.chat'); await ask('Start again'); await settled(p, 1);
    return { during, first, after, second, anew: { empty, sent: sent(), thread: await thread(p) } };
  }, page);
  await step('tableStop', async () => {
    await fresh(); win.holdAt = 1; await ask('Stop me halfway');
    await p.until('the second speaking', () => (document.querySelectorAll('.chat .say')[1]?.querySelector('p:not(.soft)')?.textContent ?? '').split(' ').length > 2); await still(p);
    await tap(p, bud('stop')); await settled(p, 1); win.holdAt = null; await pause(200);
    return { thread: await thread(p), box: await body(p) };
  }, page);
  await step('tableFailed', async () => {
    await fresh(); win.seatFails = [P.table.seats[1]]; win.seatSkips = [P.table.seats[2]]; await ask('Two of you cannot'); await settled(p, 1); await still(p);
    const seen = { thread: await thread(p), words: await p.text('.chat') }; await look(p, 'table-failed'); win.seatFails = win.seatSkips = null; return seen;
  }, page);
  await step('tablePast', async () => {
    await fresh(); await tap(p, bud('rim:room')); await still(p); await inView(p, bud('rset:target')); await tap(p, bud('rset:target')); await has(p, 'input[aria-label="Spend target"]'); const target = Number(await slide(p, 'Spend target', 0)); await still(p); await shutPanel(p); await tap(p, bud('rim:room')); await still(p);
    win.seatUsd = 0.03; win.holdAt = 3; await ask('Spend it'); await p.until('the fourth speaking', () => (document.querySelectorAll('.chat .say')[3]?.querySelector('p:not(.soft)')?.textContent ?? '').split(' ').length > 2); await pause(200);
    const during = tables(await thread(p))[0], sent = sent_(); win.holdAt = null; await settled(p, 1); await pause(200);
    const over = tables(await thread(p))[0]; win.seatUsd = 0.004; return { target, hard: sent.request.hard, asked: sent.request.target, during, over };
  }, page);
}

/* ── a yes to no price, pictures still being read, and pictures on their way ── */
/** Holds every picture that is being made ready until it is let go: one at a time, or all of them. */
const gate = p => p.eval(() => { if (window.__gate) { window.__gate.on = true; return; } const g = window.__gate = { on: true, q: [] }, real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, t, q) { real.call(this, b => (g.on ? g.q.push(() => cb(b)) : cb(b)), t, q); }; });
const letOne = async p => { await p.until('a picture being read', () => window.__gate.q.length > 0); await p.eval(() => window.__gate.q.shift()()); };
const letAll = p => p.eval(() => { window.__gate.on = false; for (const f of window.__gate.q.splice(0)) f(); });
async function several(p, names) {
  const paths = []; for (const n of names) paths.push(await jpeg(p, n));
  const { root } = await p.cdp('DOM.getDocument', { depth: -1 }), { nodeId } = await p.cdp('DOM.querySelector', { nodeId: root.nodeId, selector: LIB }); await p.cdp('DOM.setFileInputFiles', { nodeId, files: paths });
}
const sendShut = p => p.eval(() => document.querySelector('.rb.send').disabled);
async function holdPass(b, rig, win) {
  let p; const page = () => p, makes = () => asked(win, 'make').length;
  const fresh = async () => { await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); };
  await step('allow', async () => {
    p = await watched(b, rig); await toGenerate(p); win.redoWith = P.unpriced;
    const before = makes(), again = {};
    const redone = async () => { await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2); await frame(p); };
    /** Send, and it asks: nothing goes. Then, where told to, his yes. */
    const asks = async (allow = true) => { await tap(p, S('send')); await has(p, '.panel .pn.big'); await pause(200); const seen = { buttons: await words(p, '.panel .swap'), sent: makes() - before }; if (allow) { await tap(p, S('unknown')); await lacks(p, '.panel'); await pause(150); } else await shutPanel(p); return seen; };
    await redone(); again.first = await asks(); await tap(p, S('edit')); await strip(p, 1); await frame(p); again.edit = await asks(false);
    await redone(); await asks(); await tap(p, S('move')); await strip(p, 1); await p.until('a video', () => /Video/.test(document.querySelector('.how .mode b')?.textContent ?? '')); await frame(p); again.move = await asks(false);
    await redone(); await asks(); await tap(p, S('un:0')); await strip(p, 1); again.removed = await asks();
    await addOne(p, 'more.jpg', 2); await frame(p); again.added = await asks();
    await tap(p, S('send')); await p.until('it is made', () => !!document.querySelector('[data-st="keep"]'));
    win.redoWith = null; return { again, sent: makes() - before, unknownOk: asked(win, 'make').at(-1)?.body.request.unknownOk === true };
  }, page);
  await step('reading', async () => {
    await fresh(); await tap(p, S(`p:${P.pair.provider}`)); await has(p, '.cz textarea'); await model(p, P.pair.image); await type(p, '.cz textarea', 'Both of them in one'); const before = makes();
    const state = async () => { await frame(p); return { atts: (await attrs(p, '.cz .att', 'data-st')).length, shut: await sendShut(p), add: await addp(p) }; };
    await gate(p); await several(p, ['r1.jpg', 'r2.jpg']); await p.until('it says so', () => /Reading it/.test(document.querySelector('.how .addp')?.innerText ?? '')); const none = await state();
    await tap(p, '.cz textarea'); await p.enter(); await pause(200);
    await letOne(p); await strip(p, 1); const one = await state();
    await letAll(p); await strip(p, 2); const both = await state(), early = makes() - before;
    return { none, one, both, early };
  }, page);
  await step('onItsWay', async () => {
    const before = makes();
    await p.eval(() => { const real = window.fetch.bind(window), go = new Promise(r => { window.__upload = r; }); window.fetch = async (u, o) => { if (String(u).includes('/link/v1/look/')) await go; return real(u, o); }; });
    await tap(p, S('send')); await p.until('on its way', () => [...document.querySelectorAll('.lobe[data-st=stop]')].some(e => e.innerText.includes('Sending your picture'))); await pause(250);
    await tap(p, S('un:0')); await pause(300); const during = (await attrs(p, '.cz .att', 'data-st')).length, waiting = makes() - before;
    await p.eval(() => window.__upload()); await p.until('it is made', () => !!document.querySelector('[data-st="keep"]'));
    return { during, waiting, sources: asked(win, 'make').at(-1).body.request.sources.map(s => Object.keys(s)[0]), sent: makes() - before };
  }, page);
  await step('fewer', async () => {
    await fresh(); await tap(p, S(`p:${P.pair.provider}`)); await has(p, '.cz textarea'); await model(p, P.pair.image);
    await gate(p); await several(p, ['f1.jpg', 'f2.jpg']); await p.until('reading', () => window.__gate.q.length > 0); await model(p, P.pair.video); await letAll(p); await strip(p, 1); await pause(300);
    const fewer = { atts: (await attrs(p, '.cz .att', 'data-st')).length, told: /takes at most 1\b/.test(await said(p)) };
    await fresh(); await tap(p, S(`p:${P.zero.provider}`)); await has(p, '.cz textarea'); await model(p, P.zero.taker);
    await gate(p); await several(p, ['z1.jpg']); await p.until('reading', () => window.__gate.q.length > 0); await model(p, P.zero.none); await letAll(p); await p.until('told', () => /takes no picture/.test(document.body.innerText)); await pause(300);
    return { fewer, none: { atts: (await attrs(p, '.cz .att', 'data-st')).length, add: await addp(p) } };
  }, page);
}

/* ── how it looks ── */
async function looksPass(b, rig) {
  let p; const page = () => p;
  await step('looks', async () => {
    p = await watched(b, rig); await toGenerate(p); await has(p, '.drop'); await tap(p, S('kind:video')); await pause(400); await look(p, 'who-filter');
    await tap(p, S('kind:video')); await choose(p, S('library'), await jpeg(p, 'look.jpg')); await has(p, S('drop')); await pause(400); await look(p, 'who-photo');
    await tap(p, S(`p:${P.photo.provider}`)); await has(p, '.cz textarea'); await strip(p, 1); await openMenu(p); await pause(300); await look(p, 'mode-menu'); await shutPanel(p);
    await toWall(p); await redo(p, 'two'); await landed(p); await strip(p, 2); await pause(400); await look(p, 'redo-two');
    await toWall(p); await openSheet(p); await look(p, 'add-empty');
    await put(p, await jpeg(p, 'sheet.jpg', 1200, 900)); await type(p, '.addsheet textarea', 'The porch, last summer'); await p.eval(() => document.activeElement?.blur()); await look(p, 'add-picture');
    await p.reload(); await p.until('home', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await toGenerate(p); await tap(p, S(`p:${P.slider.provider}`)); await has(p, '.cz textarea'); await model(p, P.slider.model); await still(p); await look(p, 'row-slides');
    return true;
  }, page);
}

const rigs = [], wins = []; let b = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 120 s', ...out }); process.exit(1); }, 120_000);
try {
  const { startRig } = await import('./rig.mjs'), { openWindow, wallOf } = await import('./window.mjs');
  const { bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const pocket = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } });
  await pocket.ready();
  /** His wall with three of this session's kind at its head: made from two pictures, a clip, and one whose maker is gone. */
  const theWall = () => { const old = wallOf(), own = (id, more) => ({ id, day: old[0].day, at: Date.now(), ratio: 1.5, prompt: `${id}: a porch in the evening`, label: 'Imagine', provider: 'xai', hue: 2, ...more }); return [own('two', { from: [1.1, 4.2] }), own('one', { from: [2.6] }), own('clip', { seconds: P.clip.seconds }), own('gone', { from: [.3, 3.3], retired: true }), ...old]; };
  const more = async () => { const rig = await startRig({ pocket }); rigs.push(rig); const win = await openWindow(rig, { composer: K.contract, wall: theWall() }); wins.push(win); rig.win = win; return { rig, win }; };
  b = await browser(dir);
  await Promise.all([composePass, redoPass, addPass, looksPass, slidePass, tallPass, tablePass, holdPass, ...VIEWS.map(rowsPass)].map(async pass => { const { rig, win } = await more(); await pass(b, rig, win); }));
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
