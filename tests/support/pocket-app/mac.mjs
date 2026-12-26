// v6.8.8.14 session 3 — uses the Files, the Hub's results, the notices, the swipes and the update pill of TIA's iPhone app (src/pocket/) in
// headless Chromium (./browser.mjs), served as the launcher serves it on the real TIA Link (./rig.mjs), with the real Shelf over a temp folder, a
// pretend LocAI window that holds the Hub's results (./window.mjs) and a stand-in push service, and prints what it saw as one line of JSON. Run by
// tests/mounted-ui/v68814-s3-pocket-files-review.tsx, which gives it the real composer contract in a file. Four passes side by side, each against
// a pretend Mac of its own. With POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, errors, exe, home, newPage, paired, pause } from './browser.mjs';
import { picture, wallOf, openWindow } from './window.mjs';

const say = o => { console.log(JSON.stringify(o)); };
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const K = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const VIEWS = [['440x956', 440, 956], ['440x894', 440, 894], ['375x812', 375, 812]], SCHEMES = [['night', 'dark'], ['day', 'light']];
const out = {}, looks = {}, big = {}, csp = [], windows = [], rigs = [];
const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-mac-'));
async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 600) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t, out[name]?.error ?? ''); }

/* ── looking ── */
const frames = p => p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
/** The screen has come to rest (it slides in). */
const still = p => p.eval(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))).then(() => true));
async function look(p, name) {
  for (const [size, w, h] of VIEWS) for (const [sky, scheme] of SCHEMES) {
    await p.view(w, h, scheme);
    await p.until(`the ${sky} sky at ${size}`, (s, width) => document.documentElement.dataset.sky === s && innerWidth === width, [sky, w]);
    await frames(p); await still(p);
    looks[`${name} ${size} ${sky}`] = await p.eval(() => window.__t.measure());
    await p.shot(`${name}-${size}-${sky}`);
  }
  await p.view(440, 956, 'dark'); await frames(p);
}
async function large(p, name) {
  await p.view(375, 812, 'dark'); await p.eval(() => { document.documentElement.style.fontSize = '24px'; }); await frames(p); await still(p);
  big[name] = { ...await p.eval(() => window.__t.measure()), root: await p.eval(() => getComputedStyle(document.documentElement).fontSize) };
  await p.shot(`${name}-24px`);
  await p.eval(() => { document.documentElement.style.fontSize = ''; }); await p.view(440, 956, 'dark'); await frames(p);
}
const BACK = { css: '.bar .pill' };
const text = p => p.eval(() => document.body.innerText.replace(/\s+/g, ' '));
/** A page with what a pass needs in it before the app loads: what the browser refused, what was downloaded, and `inject`. */
async function phone(b, rig, inject, o = {}) {
  const p = await newPage(b, rig, { reduced: true, ...o });
  await p.cdp('Log.enable');
  b.watchers.set(p.sessionId, m => {
    if (m.method === 'Log.entryAdded' && /Content Security Policy|violates the following/i.test(m.params.entry.text) && !/\/link\/v1\/run\//.test(m.params.entry.url ?? '') && !/sandbox/i.test(m.params.entry.text)) csp.push(m.params.entry.text.slice(0, 220));
    if (m.method === 'Page.downloadWillBegin') (p.downloads ??= []).push(m.params.suggestedFilename);
  });
  if (inject) await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if (window.top === window) (${inject})()` });
  await p.load(); const code = await rig.code();
  await p.click({ css: '.field input' }); await p.type(code.toLowerCase()); await p.click({ name: '^Pair$' }); await p.screen('words');
  await rig.confirm((await rig.mac()).pairs.at(-1).id); await home(p);
  return p;
}
const toToday = async p => { await p.click({ css: '.bar .pill', name: '^Today' }); await p.screen('today'); };

/* ── his files ── */
/** A small PDF of `n` pages, each with bars of many colours. */
function pdfOf(n) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${n} /Kids [${Array.from({ length: n }, (_, i) => `${3 + i * 2} 0 R`).join(' ')}] >>`];
  for (let i = 0; i < n; i++) {
    const s = Array.from({ length: 40 }, (_, k) => `${((k * 7 + i) % 40) / 40} ${k / 40} ${1 - k / 40} rg ${10 + k * 14} ${80 + (k % 5) * 60} 13 300 re f`).join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  }
  let body = '%PDF-1.4\n'; const at = objs.map((o, i) => { const x = body.length; body += `${i + 1} 0 obj\n${o}\nendobj\n`; return x; });
  const xref = body.length; body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(x => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
const MD = '# Parking for Friday\n\nThe **Central lot**, Friday to Monday. A line with a tag: <script>window.__ran = "script"</script>\n\n<img src=x onerror="window.__ran = \'onerror\'">\n\n![a map](https://example.com/map.png)\n\n- [x] Ask Sam\n- [ ] Pay for it\n\n| Lot | Price |\n| --- | --- |\n| Central | $90 |\n| Harbour | $140 |\n\n> Nothing over a hundred.\n\n```\nnode book.js --lot central\n```\n';
const PLAIN = 'Line one of the notes.\n<b>not bold</b>\n' + 'A rather long line that has to wrap on a phone, because nobody can read sideways while walking.\n'.repeat(4);
/** Newest first: the hours ago are the order. */
const FILES = [['parking.md', MD, 1], ['notes.txt', PLAIN, 2], ['lease.pdf', pdfOf(3), 3], ['manual.pdf', pdfOf(30), 3.5], ['letter.docx', Buffer.from('PK not really a Word file'.repeat(40)), 4], ['a-very-long-name-of-a-file-that-somebody-saved-without-thinking-about-phones-at-all.md', '# Old\n', 30]];

async function filesPass(b) {
  const folder = join(dir, 'shelf-folder'), empty = join(dir, 'empty-folder'); mkdirSync(folder); mkdirSync(empty);
  for (const [name, data, ago] of FILES) { const f = join(folder, name); writeFileSync(f, data); const t = new Date(Date.now() - ago * 3600e3); utimesSync(f, t, t); }
  const { createShelf } = await import('../../../scripts/tai-store/shelf.mjs');
  const shelf = createShelf({ dir: join(dir, 'shelf-state'), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) });
  const add = async f => { const pre = await shelf.preview(f); const got = await shelf.add({ path: f, previewDigest: pre.body.digest }); if (got.code !== 200) throw new Error(JSON.stringify(got.body)); return got.body.folder.id; };
  // As the launcher hands it to TIA Link (scripts/dev-local.mjs).
  const rig = await startRig({ pocket: POCKET, shelf: { folders: () => shelf.status().folders.filter(f => f.state === 'active').map(f => ({ id: f.id, name: f.label })), scan: id => shelf.scan(id), read: (id, rel) => shelf.read(id, rel) } }); rigs.push(rig);
  let p;
  const rows = () => p.eval(() => [...document.querySelectorAll('[data-view=files] .row b')].map(e => e.innerText));
  const fetched = () => p.eval(() => performance.getEntriesByType('resource').filter(e => e.name.includes('/link/v1/file/')).length);
  const openFile = async name => { await p.click({ css: '.row', name: `^${name}` }); await p.screen('reader'); await p.until('the file', () => !['getting'].includes(document.querySelector('[data-view=reader]').dataset.kind)); };
  const back = async () => { await p.click({ css: '.bar .pill', name: '^Files' }); await p.screen('files'); await p.until('the list', () => !!document.querySelector('[data-view=files] .row')); };
  await step('shelfStates', async () => {
    p = await phone(b, rig, () => {
      window.__share = []; window.__anchors = 0; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__anchors++; return click.call(this); };
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', { value: d => new Promise((ok, no) => window.__share.push({ name: d.files[0].name, size: d.files[0].size, ok: () => ok(), no: n => no(new DOMException('x', n)) })), configurable: true });
    });
    await toToday(p); await p.click({ css: '.row', name: '^Files' }); await p.screen('files');
    await p.sees('no folder on your Shelf yet'); const none = await text(p); await look(p, 'files-no-shelf');
    await add(empty); await p.click(BACK); await p.screen('today'); await p.click({ css: '.row', name: '^Files' }); await p.sees('hold nothing I can read'); const bare = await text(p); await look(p, 'files-nothing-to-read');
    return { none, bare };
  });
  await step('files', async () => {
    await add(folder); await p.click(BACK); await p.screen('today'); await p.click({ css: '.row', name: '^Files' }); await p.until('the files', n => document.querySelectorAll('[data-view=files] .row').length === n, [FILES.length]);
    const list = await rows(), backTo = await p.text('.bar .pill'), paths = await p.eval(() => document.body.innerHTML); await look(p, 'files'); await large(p, 'files');
    await p.click({ css: '.finder input' }); await p.type('lease'); await p.until('one found', () => document.querySelectorAll('[data-view=files] .row').length === 1); const found = { rows: await rows(), head: await p.text('.scroll h2') };
    await p.eval(() => document.querySelector('.finder input').select()); await p.type('zebra'); await p.sees('Nothing on your Shelf is called'); const nothing = await p.text('.scroll'); await look(p, 'files-nothing-found');
    await p.eval(() => document.querySelector('.finder input').select()); await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await p.until('all again', n => document.querySelectorAll('[data-view=files] .row').length === n, [FILES.length]);
    return { list, backTo, found, nothing, paths: paths.includes(dir), fetched: await fetched(), downloads: p.downloads?.length ?? 0, anchors: await p.eval(() => window.__anchors) };
  });
  await step('markdown', async () => {
    await openFile('parking'); await p.until('the words', () => !!document.querySelector('.read h2'));
    const seen = { kind: await p.eval(() => document.querySelector('[data-view=reader]').dataset.kind), words: await p.text('.read'), ran: await p.eval(() => window.__ran ?? null), elements: await p.eval(() => document.querySelectorAll('.read script,.read img,.read a').length), table: await p.eval(() => document.querySelectorAll('.read td').length), fetched: await fetched(), shareAsked: await p.eval(() => window.__share.length) };
    await look(p, 'reader-markdown'); await large(p, 'reader-markdown'); return seen;
  });
  await step('share', async () => {
    const button = () => p.eval(() => document.querySelectorAll('[data-view=reader] .bar .pill')[1]?.innerText.trim());
    await p.click({ name: '^Share or save$' }); await p.until('the sheet', () => window.__share.length === 1); const open = await button();
    await p.eval(() => window.__share[0].no('AbortError')); await frames(p); await pause(150); const cancelled = { button: await button(), toast: await p.text('.toast') };
    await p.click({ name: '^Share or save$' }); await p.until('the sheet again', () => window.__share.length === 2); const before = await button();
    await p.eval(() => window.__share[1].ok()); await p.until('that it is done', () => /Shared or saved/.test(document.querySelector('[data-view=reader] .bar').innerText));
    return { open, cancelled, before, after: await button(), name: await p.eval(() => window.__share[1].name), downloads: p.downloads?.length ?? 0, anchors: await p.eval(() => window.__anchors) };
  });
  await step('plain', async () => { await back(); await openFile('notes'); await p.until('the words', () => !!document.querySelector('.read.plain')); const seen = { words: await p.text('.read.plain'), bold: await p.eval(() => document.querySelectorAll('.read b').length) }; await look(p, 'reader-text'); return seen; });
  await step('pdf', async () => {
    await back(); await openFile('lease');
    await p.until('the first page drawn', () => { const c = document.querySelector('.page canvas'); if (!c?.width) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4 * 101) if (d[i + 3] && (d[i] < 200 || d[i + 2] < 200)) return true; return false; }, [], 20_000);
    const seen = await p.eval(() => { const c = document.querySelector('.page canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, set = new Set(); for (let i = 0; i < d.length; i += 4 * 37) set.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3); return { pages: document.querySelectorAll('.page canvas').length, labels: [...document.querySelectorAll('.page canvas')].map(e => e.getAttribute('aria-label')), colours: set.size, width: c.width, failed: document.querySelectorAll('.page figcaption').length }; });
    await look(p, 'reader-pdf'); return seen;
  });
  await step('longPdf', async () => {
    await back(); await openFile('manual'); await p.until('the pages', () => document.querySelectorAll('.page canvas').length === 30, [], 20_000);
    /** Where he is, as parts of the whole; then what is in view has to be drawn. */
    const inView = () => { const box = document.querySelector('[data-view=reader] .scroll').getBoundingClientRect(); const seen = [...document.querySelectorAll('.page canvas')].filter(c => { const r = c.getBoundingClientRect(); return Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 40; }); return seen.length && seen.every(c => { if (c.width < 100) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4 * 101) if (d[i + 3] && (d[i] < 200 || d[i + 2] < 200)) return true; return false; }) ? seen.map(c => c.getAttribute('aria-label')) : null; };
    const to = f => p.eval(x => { const s = document.querySelector('[data-view=reader] .scroll'); s.scrollTop = x * (s.scrollHeight - s.clientHeight); }, f);
    const seen = [];
    // Back and forth, faster than a page is drawn, then slower, and each time he stops.
    for (const run of [[.3, .6, 1, .5, 0, .9, .1, 1], [.5, .45, .55, .5], [.2, .8, .2, .8, 0]]) {
      for (const f of run) { await to(f); await frames(p); }
      seen.push(await p.until('the pages in view', inView, [], 20_000));
    }
    const failed = await p.eval(() => ({ captions: document.querySelectorAll('.page figcaption').length, words: /could not be drawn/.test(document.body.innerText), held: [...document.querySelectorAll('.page canvas')].filter(c => c.width).length }));
    return { seen, ...failed };
  });
  await step('word', async () => { await back(); await openFile('letter'); const seen = { words: await p.text('[data-view=reader]'), share: await p.count({ name: '^Share or save$' }) }; await look(p, 'reader-word'); await back(); return { ...seen, downloads: p.downloads?.length ?? 0, anchors: await p.eval(() => window.__anchors) }; });
}

/* ── the Hub's results ── */
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Tip calculator</title><style>body{font:18px system-ui;padding:20px;background:#fff;color:#111}</style></head><body><h1>Tip calculator</h1><p id="p">Not run.</p><script>
(async()=>{const o={ran:true};document.getElementById('p').textContent='It runs. 18% of $40 is $7.20.';
try{await fetch('/remote/app.js');o.fetch='went'}catch(e){o.fetch='refused'}
try{localStorage.setItem('x','1');o.storage='kept'}catch(e){o.storage='refused'}
try{const c=new RTCPeerConnection();c.createDataChannel('x');o.rtc='made'}catch(e){o.rtc='refused'}
parent.postMessage({tia:'test-page',o},'*')})()</script></body></html>`;
const card = (jobId, kind, title, body, more = {}) => ({ jobId, artifactId: `a-${jobId}`, revision: 1, contentHash: `h-${jobId}-1`, kind, title, line: `${title}, ready for you`, checks: { passed: 3, of: 3, notes: [] }, workers: [{ role: 'Writer', provider: 'anthropic', model: 'claude-sonnet-5-6' }, { role: 'Checker', provider: 'google', model: 'gemini-4-argon' }], spentUsd: 0.42, actions: ['accept', 'revise', 'reject'], body: { kind, ...body }, ...more });
const CARDS = () => [
  card('j1', 'interactive-web', 'Tip calculator', { entry: 'index.html', files: ['index.html'] }),
  card('j2', 'document', 'The trip plan', { files: [{ name: 'plan.md' }, { name: 'out/chart.png' }, { name: 'page.html' }] }),
  card('j3', 'code', 'Faster search', { files: ['src/utils/search.ts', 'tests/search.test.ts'], added: 120, removed: 33, pullRequest: 140 }, { checks: { passed: 4, of: 5, notes: ['lint: one warning stands'] } }),
  card('j5', 'answer', 'A very long answer', { text: 'The first part of it.', cut: true }),
  card('j4', 'answer', 'What the lease says', { text: '## Short answer\n\nYou may leave with **two months** of notice.\n\n1. Write it down.\n2. Send it.' }, { checks: { passed: 0, of: 0, notes: [] }, spendOpen: true }),
  /* v6.8.8.14 Z.1: what he settled before */
  card('j6', 'interactive-web', 'Mileage log', { entry: 'index.html', files: ['index.html'] }, { actions: [], settled: 'accepted' }),
  card('j7', 'document', 'Packing list', { files: [{ name: 'plan.md' }] }, { actions: [], settled: 'finished' }),
];
async function reviewPass(b) {
  const rig = await startRig({ pocket: POCKET, times: { tabAck: 1500 } }); rigs.push(rig);
  const files = { 'plan.md': Buffer.from(MD), 'out/chart.png': Buffer.from(picture(2, 320, 220).split(',')[1], 'base64'), 'page.html': Buffer.from('<script>parent.__ran="page"</script><p>A page among the files</p>') };
  let win, p;
  const verbs = () => p.eval(() => [...document.querySelectorAll('.verdicts button, .revise button')].map(e => `${e.innerText.trim()}${e.disabled ? ' (off)' : ''}`));
  const openCard = async title => { await p.click({ css: '.row', name: `^${title}` }); await p.screen('review'); };
  const toList = async () => { await p.click(BACK); await p.screen('reviews'); };
  await step('nowResult', async () => {
    win = await openWindow(rig, { composer: K.contract, review: { cards: CARDS(), html: PAGE, files } }); windows.push(win);
    p = await phone(b, rig, () => { addEventListener('message', e => { if (e.data?.tia === 'test-page') window.__sealed = e.data.o; }); });
    await p.until('the result on Now', () => /Look at it here/.test(document.querySelector('.need')?.innerText ?? ''));
    const need = await p.text('.need'); await look(p, 'now-result'); await large(p, 'now-result');
    await p.click({ css: '.need' }); await p.screen('review'); const tapped = { title: await p.text('h1'), backTo: await p.text('.bar .pill') };
    await p.click(BACK); await home(p);
    await toToday(p); await p.click({ css: '.row', name: '^Results' }); await p.screen('reviews');
    const list = await p.eval(() => [...document.querySelectorAll('[data-view=reviews] .row b')].map(e => e.innerText)); await look(p, 'reviews'); await large(p, 'reviews');
    return { need, tapped, list };
  });
  await step('sealed', async () => {
    await openCard('Tip calculator'); await look(p, 'review-interactive'); await p.click({ name: '^Try it here$' }); await p.screen('page');
    await p.until('the page’s own report', () => !!window.__sealed, [], 15_000);
    const frame = await p.eval(() => { const f = document.querySelector('iframe'); return { sandbox: f.getAttribute('sandbox'), src: f.getAttribute('src') }; });
    const sealed = await p.eval(() => window.__sealed); await look(p, 'page-sealed');
    await p.click({ name: '^Close$' }); await p.screen('review'); return { frame, sealed };
  });
  await step('accept', async () => {
    const before = { verbs: await verbs(), words: await text(p), reject: await p.count({ name: 'Reject' }) };
    await p.click({ name: '^Accept$' }); await p.sees('Accepted\\. Thank you');
    return { ...before, after: await verbs(), sent: win.verdicts.slice() };
  });
  await step('revise', async () => {
    await toList(); await openCard('The trip plan'); await look(p, 'review-document'); await large(p, 'review-document');
    await p.click({ name: '^Revise$' }); await p.until('the box', () => !!document.querySelector('.revise textarea'));
    const empty = await verbs(), n = win.verdicts.length;
    await p.eval(() => document.querySelector('.revise').requestSubmit()); await p.type('   '); const blank = await verbs(); await p.eval(() => document.querySelector('.revise').requestSubmit()); await pause(150);
    const unsent = win.verdicts.length - n;
    await p.type('Add the Sunday train.  '); await look(p, 'review-revise');
    await p.click({ name: '^Send it back$' }); await p.sees('It goes back with your words');
    return { empty, blank, unsent, sent: win.verdicts.slice(n) };
  });
  await step('documentFiles', async () => {
    const open = async (name, ready) => { await p.click({ css: '.row', name: `^${name}` }); await p.screen('reader'); await p.until(name, ready); };
    const close = async () => { await p.click({ css: '.bar .pill', name: '^Result' }); await p.screen('review'); };
    await open('out/chart.png', () => document.querySelector('.picture')?.naturalWidth > 0); const pic = await p.eval(() => ({ w: document.querySelector('.picture').naturalWidth, h: document.querySelector('.picture').naturalHeight })); await look(p, 'reader-picture'); await close();
    await open('page.html', () => !!document.querySelector('.read.plain')); const page = { words: await p.text('.read.plain'), ran: await p.eval(() => window.__ran ?? null), frames: await p.count({ css: 'iframe' }) }; await close();
    await open('plan.md', () => !!document.querySelector('.read h2')); const md = { ran: await p.eval(() => window.__ran ?? null), elements: await p.eval(() => document.querySelectorAll('.read script,.read img').length) }; await close();
    return { pic, page, md };
  });
  await step('code', async () => {
    await toList(); await openCard('Faster search'); const seen = { verbs: await verbs(), words: await text(p), accept: await p.count({ name: '^Accept' }), reject: await p.count({ name: 'Reject' }) }; await look(p, 'review-code'); await large(p, 'review-code'); return seen;
  });
  await step('answer', async () => {
    await toList(); await openCard('What the lease says'); const seen = { words: await text(p), strong: await p.eval(() => document.querySelectorAll('.read strong').length), verbs: await verbs() }; await look(p, 'review-answer'); return seen;
  });
  await step('history', async () => {
    await toList(); await p.eval(() => { window.__sealed = null; });
    const groups = await p.eval(() => [...document.querySelectorAll('[data-view=reviews] .scroll > *')].reduce((g, e) => { if (e.matches('h2')) g.push([e.innerText]); else if (e.matches('.row')) g.at(-1)?.push(e.innerText.replace(/\s+/g, ' ').trim()); return g; }, []));
    await openCard('Mileage log'); const seen = { groups, words: await text(p), verbs: await verbs(), buttons: await p.count({ name: '^(Accept|Revise|Reject)' }) }; await look(p, 'review-settled');
    await p.click({ name: '^Try it here$' }); await p.screen('page'); await p.until('the page’s own report', () => !!window.__sealed, [], 15_000);
    seen.sealed = await p.eval(() => window.__sealed); seen.src = await p.eval(() => document.querySelector('iframe').getAttribute('src')); await p.click({ name: '^Close$' }); await p.screen('review');
    await toList(); await openCard('Packing list'); seen.finished = await text(p); await p.click({ css: '.row', name: '^plan.md' }); await p.until('its words', () => !!document.querySelector('.read h2')); await p.click({ css: '.bar .pill', name: '^Result' }); await p.screen('review');
    seen.sent = win.verdicts.filter(v => ['j6', 'j7'].includes(v.jobId)).length; return seen;
  });
  await step('cut', async () => {
    await toList(); await openCard('A very long answer'); const seen = { words: await text(p), verbs: await verbs(), accept: await p.count({ name: '^Accept' }) }; await look(p, 'review-cut');
    await toList(); await openCard('What the lease says'); return seen;
  });
  await step('moved', async () => {
    const newer = win.cards.map(c => (c.jobId === 'j4' ? { ...c, revision: 2, contentHash: 'h-j4-2', title: 'What the lease says now' } : c));
    win.tellCards(newer); await p.sees('The job has gone on'); const seen = { words: await text(p), verbs: await verbs() }; await look(p, 'review-moved');
    await p.click({ name: '^Show me the new one$' }); await p.sees('What the lease says now'); seen.then = await verbs();
    // The window has gone on without having told yet: the answer he gives is refused, and said to him.
    win.cards = newer.map(c => (c.jobId === 'j4' ? { ...c, contentHash: 'h-j4-3' } : c)); const n = win.verdicts.length;
    await p.click({ name: '^Accept$' }); await p.until('the refusal', () => !!document.querySelector('[data-view=review] [role=alert]'));
    seen.stale = { words: await p.text('[data-view=review] [role=alert]'), taken: win.verdicts.length - n, done: /Accepted\./.test(await text(p)) };
    return seen;
  });
  await step('failedAnswer', async () => {
    await toList(); await openCard('A very long answer'); await toList(); await openCard('What the lease says now');
    const answer = async () => { await p.click({ name: '^Accept$' }); await p.until('the refusal', () => !!document.querySelector('[data-view=review] p.error'), [], 15_000); return { error: await p.text('[data-view=review] p.error'), words: await text(p) }; };
    win.cards = win.cards.map(c => (c.jobId === 'j4' ? { ...c, contentHash: 'h-j4-2' } : c)); win.fail = 'failed';
    const failed = await answer(); win.fail = null;
    await toList(); await openCard('What the lease says now');
    win.asleep = true; const asleep = await answer(); win.asleep = false;   // the window takes it and never says so
    await toList(); await openCard('The trip plan'); return { failed, asleep };
  });
  await step('asleep', async () => {
    win.shut(); await p.sees('LocAI tab isn’t awake on your Mac');
    const seen = { words: await text(p), verbs: await verbs() }; await look(p, 'review-asleep'); return seen;
  });
}

/* ── notices, a tapped notice, a new TIA ── */
/** Chromium here gives no real push address: a subscription the Mac's own code accepts is made in the page. */
const PUSH = () => {
  // The line, as a test can have it: the whole picture slow to come, or nothing passing either way while the page believes it is there.
  const Real = window.WebSocket, slow = (() => { try { return Number(localStorage.getItem('test-slow')) || 0; } catch { return 0; } })();   // a blank page and a sealed one have no storage
  window.WebSocket = class extends Real {
    constructor(...a) {
      super(...a); let handler = null, chain = Promise.resolve(); window.__line = this;
      Object.defineProperty(this, 'onmessage', { get: () => handler, set: f => { handler = f; } });
      this.addEventListener('message', e => { if (this.dead) return; chain = chain.then(() => (slow && String(e.data).includes('"type":"snapshot"') ? new Promise(r => setTimeout(r, slow)) : 0)).then(() => handler?.(e)); });
    }
    send(d) { if (!this.dead) super.send(d); }
  };
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (!window.ServiceWorker || !window.PushManager) return;
  let sub = null;
  PushManager.prototype.getSubscription = async () => sub;
  PushManager.prototype.subscribe = async function (o) {
    const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), keys = { p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) }, endpoint = 'https://web.push.apple.com/x';
    window.__subscribed = { userVisibleOnly: o.userVisibleOnly, key: o.applicationServerKey.length };
    return (sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => { sub = null; return true; } });
  };
  window.__toasts = []; new MutationObserver(() => { const t = document.querySelector('.toast')?.innerText; if (t && window.__toasts.at(-1) !== t) window.__toasts.push(t); }).observe(document, { subtree: true, childList: true, characterData: true });
  window.__worker = []; window.__sent = []; const post = ServiceWorker.prototype.postMessage; ServiceWorker.prototype.postMessage = function (m, ...a) { window.__worker.push(m); if (m.tia === 'standing') window.__sent.push(m.ids); return post.call(this, m, ...a); };
};
async function noticesPass(b) {
  const pushed = []; let refuse = false;
  const pushFetch = async (url, o) => { pushed.push({ url, method: o.method, headers: o.headers, bytes: o.body.length }); return refuse ? { status: 403, text: async () => '{"reason":"BadJwtToken"}' } : { status: 201, text: async () => '' }; };
  // A second packing of the same app, as after LocAI on the Mac was updated.
  const made = await bundlePocket({ selfRoot });
  const next = createPocket({ selfRoot, bundle: async () => ({ ...made, app: `${made.app}\n/* the next one */` }) }); await next.ready();
  let cur = POCKET; const rig = await startRig({ pocket: { ready: () => cur.ready(), file: (...a) => cur.file(...a) }, pushFetch, testNoticeMs: 150 }); rigs.push(rig);
  let p;
  const thisPhone = async () => { await p.click({ name: '^Brains, abilities' }); await p.screen('brains'); await p.click({ css: '.row', name: '^This iPhone' }); await p.screen('phone'); };
  const toNow = async () => { for (let i = 0; i < 4 && !await p.eval(() => !!document.querySelector('[data-view=now]')); i++) { await p.click(BACK); await pause(60); } await home(p); };
  const onMac = async () => (await rig.mac()).devices.filter(d => !d.revokedAt)[0].notices === true;
  const sw = 'Notices on this iPhone';
  await step('now', async () => {
    const win = await openWindow(rig, { composer: K.contract }); windows.push(win);
    p = await phone(b, rig, PUSH);
    await p.until('the service worker', () => !!navigator.serviceWorker.controller);
    const top = () => p.eval(() => document.querySelector('.view .bar').getBoundingClientRect().top);
    const now = await top(); await toToday(p); await still(p); const other = await top(); await toNow();
    return { now, other, pill: await p.count({ css: '.newer' }) };
  });
  await step('noticesOn', async () => {
    await thisPhone(); await p.until('the switch', () => !document.querySelector('[role=switch]').disabled);
    const off = { checked: await p.eval(l => window.__t.find({ css: '[role=switch]', name: l })[0].getAttribute('aria-checked'), sw), test: await p.count({ name: 'Send test notice' }), mac: await onMac() };
    await look(p, 'phone-notices-off');
    await p.click({ css: '[role=switch]', name: sw }); await p.until('the test button', () => !!window.__t.find({ name: '^Send test notice from Mac$' }).length);
    const on = { mac: await onMac(), subscribed: await p.eval(() => window.__subscribed), pushed: pushed.length };
    await look(p, 'phone-notices-on'); await large(p, 'phone-notices-on');
    return { off, on };
  });
  await step('testNotice', async () => {
    await p.click({ name: '^Send test notice from Mac$' }); await p.sees('Apple took it', 10_000);
    const first = { pushed: pushed.slice(), words: await p.text('[data-view=phone]') };
    refuse = true; await p.click({ name: '^Send test notice from Mac$' }); await p.sees('The last one did not go out', 10_000);
    const refused = { pushed: pushed.length, words: await p.text('[data-view=phone]') }; await look(p, 'phone-notices-refused'); refuse = false;
    return { first, refused };
  });
  await step('noticesOff', async () => {
    await p.click({ css: '[role=switch]', name: sw }); await p.until('off', l => window.__t.find({ css: '[role=switch]', name: l })[0].getAttribute('aria-checked') === 'false' && !window.__t.find({ name: 'Send test notice' }).length && !window.__t.find({ css: '[role=switch]', name: l })[0].disabled, [sw]);
    return { mac: await onMac() };
  });
  const tapped = async id => { await p.cdp('Page.navigate', { url: 'about:blank' }); await p.until('gone', () => location.href === 'about:blank'); await p.load(`${rig.url}#need=${encodeURIComponent(id)}`); };
  /** What came of a tap, also when it failed. */
  const sawOnTap = () => p.eval(() => ({ toasts: window.__toasts, settled: window.__worker.filter(m => m.tia === 'settled').flatMap(m => m.ids) }));
  await step('tapApproval', async () => {
    rig.card('card-tap'); await tapped('card-tap'); try { await p.screen('yes', 6000); } catch (e) { throw new Error(`${e.message.slice(0, 80)} · what the app did instead: ${JSON.stringify(await sawOnTap())}`); } await p.sees('parking pass');
    return { words: await p.text('[data-view=yes]'), hash: await p.eval(() => location.hash), hold: await p.count({ css: '.hold' }) };
  });
  /** The page opened anew at this address, its picture `ms` slow to come. */
  const cold = async (ms, hash = '') => { await p.eval(n => localStorage.setItem('test-slow', String(n)), ms); await p.cdp('Page.navigate', { url: 'about:blank' }); await p.until('gone', () => location.href === 'about:blank'); await p.load(`${rig.url}${hash}`); };
  await step('tapSlow', async () => {
    rig.card('card-slow'); const at = Date.now(); await cold(1500, '#need=card-slow');
    try { await p.screen('yes', 9000); } catch (e) { throw new Error(`${e.message.slice(0, 80)} · what the app did instead: ${JSON.stringify(await sawOnTap())}`); }
    return { took: Date.now() - at, ...await sawOnTap() };
  });
  await step('tapAway', async () => {
    await cold(0); await home(p); await p.until('the picture', () => window.__sent.length > 0);
    // iOS stopped the line without a word; the thing is raised while he is away; he taps its notice.
    await p.eval(() => { window.__line.dead = true; }); rig.card('card-away');
    await p.eval(() => { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { tia: 'open', id: 'card-away' } })); });
    await pause(1200); const meanwhile = await sawOnTap();
    await p.eval(() => { const s = window.__line; s.dead = false; s.close(); });   // and the page finds out
    try { await p.screen('yes', 9000); } catch (e) { throw new Error(`${e.message.slice(0, 80)} · what the app did instead: ${JSON.stringify(await sawOnTap())}`); }
    return { meanwhile, after: await sawOnTap() };
  });
  await step('keepsNotices', async () => {
    await cold(0); await home(p);
    // The app tidies once, a moment after the line is there: when the Mac's picture has come. The notices are put up after that, or the settled one could be gone before it is counted (run 51843464791).
    await p.until('the app has tidied once', () => window.__sent.length > 0, [], 9000);
    await p.eval(() => new Promise(r => { const w = navigator.serviceWorker, on = e => { if (e.data?.tia === 'build') { w.removeEventListener('message', on); setTimeout(r, 200); } }; w.addEventListener('message', on); w.controller.postMessage({ tia: 'build?' }); }));
    const waiting = ['card-tap', 'hub:j1:finished'], all = [...waiting, 'hub:gone:finished'];
    const shown = () => p.eval(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => n.data.id).sort());
    await p.eval(async ids => { const r = await navigator.serviceWorker.ready; for (const id of ids) await r.showNotification('TIA', { tag: id, data: { id } }); }, all);
    const before = await shown();
    await cold(1500); await p.until('the worker told what stands', () => window.__sent.length > 0, [], 9000);
    await p.until('the settled one closed', async () => !(await (await navigator.serviceWorker.ready).getNotifications()).some(n => n.data.id === 'hub:gone:finished'), [], 6000).catch(() => {});
    const seen = { before, after: await shown(), sent: await p.eval(() => window.__sent) };
    await p.eval(() => localStorage.removeItem('test-slow')); return seen;
  });
  await step('tapReview', async () => {
    const win = await openWindow(rig, { composer: K.contract, review: { cards: CARDS(), html: PAGE, files: {} } }); windows.push(win);
    await tapped('hub:j1:finished'); try { await p.screen('review', 6000); } catch (e) { throw new Error(`${e.message.slice(0, 80)} · what the app did instead: ${JSON.stringify(await sawOnTap())}`); } await p.sees('Try it here');
    return { title: await p.text('h1') };
  });
  await step('tapSettled', async () => {
    await tapped('hub:gone:finished'); await p.until('the word', () => /Already handled/.test(document.querySelector('.toast')?.innerText ?? ''));
    await p.until('the worker told', () => window.__worker.some(m => m.tia === 'settled' && m.ids.includes('hub:gone:finished')));
    await p.screen('now'); await p.shot('tap-settled');
    return { toast: await p.text('.toast'), view: await p.eval(() => document.querySelector('[data-view]').dataset.view) };
  });
  await step('update', async () => {
    await p.cdp('Page.navigate', { url: 'about:blank' }); await p.until('gone', () => location.href === 'about:blank'); await p.load(); await home(p);
    await p.until('the service worker', () => !!navigator.serviceWorker.controller); await pause(400);
    const first = await p.count({ css: '.newer' });
    cur = next; await p.eval(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await p.until('the pill', () => /App updated\. Tap to refresh/.test(document.querySelector('.newer')?.innerText ?? ''), [], 15_000);
    await look(p, 'now-updated');
    await toToday(p); const elsewhere = await p.count({ css: '.newer' }); await p.click(BACK); await home(p); const back = await p.count({ css: '.newer' });
    // He comes back to an idle Now because he tapped a notice: it comes a moment later, and he is not thrown out of what it opened.
    await p.eval(() => { window.__old = true; document.dispatchEvent(new Event('visibilitychange')); setTimeout(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { tia: 'open', id: 'phone-check' } })), 300); });
    await p.screen('checks'); await pause(2200); const tapped = await p.eval(() => ({ same: !!window.__old, view: document.querySelector('[data-view]').dataset.view }));
    await p.click(BACK); await p.screen('phone'); await p.click(BACK); await p.screen('brains'); await p.click(BACK); await home(p);
    // He just comes back: she is the new one, after a moment and not at once.
    const at = Date.now(); await p.eval(() => { window.__old = true; document.dispatchEvent(new Event('visibilitychange')); });
    await pause(700); const early = await p.eval(() => !!window.__old);
    await p.until('the new one by itself', () => !window.__old && !!document.querySelector('[data-view]'), [], 9000); const took = Date.now() - at; await home(p);
    const own = { early, took, pill: await p.count({ css: '.newer' }) };
    await thisPhone(); const onPhone = await p.count({ css: '.newer' });
    await p.eval(() => { window.__old = true; }); await p.click({ css: '.row', name: '^Reload app' }); await p.until('the app again', () => !window.__old && !!document.querySelector('[data-view]'), [], 15_000); await home(p); await pause(300);
    return { first, elsewhere, back, tapped, own, onPhone, reloaded: true, after: await p.count({ css: '.newer' }) };
  });
}

/* ── swipes back to her ── */
async function swipePass(b) {
  const rig = await startRig({ pocket: POCKET }); rigs.push(rig);
  let p;
  const view = () => p.eval(() => document.querySelector('[data-view]').dataset.view);
  /** A finger, from `from` across by `dx`. */
  async function swipe(from, dx) {
    const at = x => [{ x, y: from.y, id: 1 }];
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x) });
    for (let i = 1; i <= 6; i++) await p.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from.x + dx * i / 6) });
    await p.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await frames(p); await pause(150);
  }
  const free = dx => ({ x: dx < 0 ? 350 : 90, y: 300 });
  const world = async (name, button) => { await p.click({ name: button }); await p.screen(name); await still(p); await pause(250); };
  const tries = async (name, button, wrong) => {
    await world(name, button);
    await swipe(free(wrong), wrong); const stayed = await view();
    await swipe(free(-wrong), -wrong); const went = await view();
    await home(p); await world(name, button); await p.click(BACK); await home(p);
    return { stayed, went, button: await view() };
  };
  /** Put something on the screen that moves sideways by itself, begin the swipe on it, and take it away. */
  const onto = async (css, dx) => { const at = await p.eval(c => { const r = document.querySelector(c).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, css); await swipe({ x: dx < 0 ? Math.max(at.x, 230) : Math.min(at.x, 210), y: at.y }, dx); return view(); };
  await step('swipes', async () => {
    const win = await openWindow(rig, { composer: K.contract, wall: wallOf([[0, 6], [2, 4]]) }); windows.push(win);
    p = await phone(b, rig, null); await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    const generate = await tries('generate', '^Generate', 200), interact = await tries('interact', '^Interact', -200);
    return { generate, interact };
  });
  await step('keeps', async () => {
    await world('generate', '^Generate');
    await p.until('who makes it', () => !!document.querySelector('[data-st="p:xai"]')); await pause(500); await p.click({ css: '[data-st="p:xai"]' });
    await p.until('the price', () => !!document.querySelector('.cost')); await p.click({ css: '.cost' }); await p.until('the slider', () => !!document.querySelector('input[type=range][aria-label="Hard Stop"]')); await still(p); await pause(700);
    const value = () => p.eval(() => document.querySelector('input[type=range][aria-label="Hard Stop"]').value), before = await value();
    const onSlider = await onto('input[type=range][aria-label="Hard Stop"]', -200), moved = (await value()) !== before;
    // The page's policy refuses a style written as an attribute, so these are set one by one.
    const wide = await p.eval(() => { const box = document.createElement('div'), row = document.createElement('div'); box.id = 'sideways'; row.textContent = 'a row that scrolls sideways'; Object.assign(box.style, { position: 'absolute', zIndex: '999', left: '20px', right: '20px', top: '200px', height: '80px', overflowX: 'auto' }); Object.assign(row.style, { width: '1200px', height: '80px' }); box.append(row); document.querySelector('[data-view=generate]').append(box); return box.scrollWidth - box.clientWidth; });
    const onScroller = await onto('#sideways', -200); if (onScroller !== 'generate') return { onSlider, moved, onScroller, wide };
    await p.eval(() => document.querySelector('#sideways').remove()); await p.click(BACK); await home(p);
    return { onSlider, moved, onScroller, wide };
  });
  await step('pager', async () => {
    await world('generate', '^Generate'); await p.click({ name: '^Gallery$' }); await p.screen('gallery'); await still(p);
    await p.until('the pictures', () => !!document.querySelector('.tile.seen'));
    await p.click({ css: '.tile.seen', under: true }); await p.until('the picture open', () => !!document.querySelector('.gbig.on')); await pause(600);
    const which = () => p.eval(() => document.querySelector('.gcap')?.innerText.replace(/\s+/g, ' ').trim()), before = await which();
    const at = await p.eval(() => { const r = document.querySelector('.gbig').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await swipe({ x: at.x + 100, y: at.y }, -200); await p.until('the next picture', s => document.querySelector('.gcap')?.innerText.replace(/\s+/g, ' ').trim() !== s, [before]);
    return { before, after: await which(), view: await view(), open: await p.count({ css: '.gbig.on' }) };
  });
}

const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
let b = null, POCKET, bundlePocket, createPocket, startRig;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 150 s', ...out }); process.exit(1); }, 150_000);
try {
  ({ startRig } = await import('./rig.mjs'));
  ({ bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs'));
  POCKET = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } });
  await POCKET.ready();
  b = await browser(join(dir, 'profile'));
  await Promise.all([filesPass, reviewPass, noticesPass, swipePass].map(pass => pass(b)));
  say({ ...out, looks, big, csp, errors });
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  clearTimeout(deadline);
  for (const w of windows) { try { w.close(); } catch { /* shut */ } }
  await b?.close().catch(() => {});
  await Promise.all(rigs.map(r => r.close().catch(() => {})));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
  process.exit(0);
}
