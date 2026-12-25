// v6.8.8.13 session 1 (0.2): no page LocAI serves runs a script from another machine. The Grok app builder's banner
// (grok.com/grok-app-builder/extensions.js) is gone from every HTML document, and the two typefaces come from LocAI
// itself. Held on the real things: the committed pages, the repo's own vite.config.ts serving and building index.html,
// and the launcher's own page. Loopback only; no other network, no Mac, no dates that depend on today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin, Rollup } from 'vite';
// @ts-expect-error plain ESM beside the Vite config
import { createHeadInjector } from '../../scripts/grok-pwa-shared.mjs';
// @ts-expect-error plain ESM, the page the launcher serves to the owner's phone
import { REMOTE_PAGE } from '../../scripts/remote/remote-page.mjs';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ROOT = process.cwd(), CONFIG = resolve(ROOT, 'vite.config.ts');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
function walk(dir: string): string[] {
  return readdirSync(resolve(ROOT, dir), { withFileTypes: true }).flatMap(e =>
    e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}

/* ── the detector ───────────────────────────────────────────────────────── */
/** True for an address on another machine: anything with a scheme or `//host` that is not loopback over http(s). */
function elsewhere(address: string): boolean {
  const a = address.trim();
  if (!/^([a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(a)) return false;
  return !/^(https?:)?\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?([/?#]|$)/i.test(a);
}
const attr = (tag: string, name: string) => {
  const m = new RegExp(`(?<![\\w-])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return m ? m[1] ?? m[2] ?? m[3] ?? '' : undefined;
};
/** Every way a page's markup would run another machine's script. */
function foreignScripts(html: string): string[] {
  const found: string[] = [];
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = attr(tag, 'src');
    if (src !== undefined && elsewhere(src)) found.push(`script src ${src}`);
  }
  for (const [, body] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    for (const [, address] of body.matchAll(/(?:\bimport\s*\(?\s*|\bfrom\s*|\bimportScripts\s*\(\s*)["'`]((?:https?:)?\/\/[^"'`]+)/gi)) {
      if (elsewhere(address)) found.push(`inline import ${address}`);
    }
  }
  if (/grok\.com/i.test(html)) found.push('names grok.com');
  return found;
}
/** Every address a page or stylesheet would ask another machine for while loading. */
function foreignLoads(text: string): string[] {
  const found: string[] = [];
  for (const [tag] of text.matchAll(/<[a-z][^>]*>/gi)) {
    for (const name of ['href', 'src']) { const v = attr(tag, name); if (v !== undefined && elsewhere(v)) found.push(v); }
  }
  for (const [, a, b] of text.matchAll(/@import\s+["']([^"']+)["']|url\(\s*["']?([^"')]+)/gi)) if (elsewhere(a ?? b)) found.push(a ?? b);
  return found;
}
const clean = (html: string, what: string) => assert.deepEqual(foreignScripts(html), [], what);

async function main() {
  proves({ ...C, id: 'v68813.s1.g02.detector-sees', sourceRef: 'tests/storage-integrity/v68813-no-external-scripts.ts#foreignScripts' }, () => {
    for (const bad of [
      '<script src="https://grok.com/grok-app-builder/extensions.js" defer></script>',
      '<script src="//cdn.example/x.js"></script>',
      '<SCRIPT DEFER SRC=HTTPS://CDN.EXAMPLE/X.JS></SCRIPT>',
      '<script type="module">import x from "https://cdn.example/x.js";</script>',
      '<script>importScripts(\'//cdn.example/w.js\')</script>',
      '<script src="http://127.0.0.1.example/x.js"></script>',
    ]) assert.ok(foreignScripts(bad).length > 0, `not flagged: ${bad}`);
    for (const good of ['/src/main.tsx', './x.js', 'x.js', 'http://127.0.0.1:5173/x.js', 'http://localhost/x.js']) {
      clean(`<script type="module" src="${good}"></script>`, good);
    }
    assert.deepEqual(foreignLoads('<link href="https://fonts.googleapis.com/css2"><link href="/fonts/fonts.css">@import "//a.example/b.css";'),
      ['https://fonts.googleapis.com/css2', '//a.example/b.css']);
  });

  /* a. the pages as committed, and the launcher's own page */
  const pages = ['index.html', 'scripts/install-page.html', ...walk('public').filter(p => p.endsWith('.html'))];
  proves({ ...C, id: 'v68813.s1.g02.committed-pages', sourceRef: 'index.html; public/*.html; scripts/install-page.html' }, () => {
    assert.ok(pages.length >= 3, `pages found: ${pages.join(', ')}`);
    for (const page of pages) clean(read(page), page);
  });
  proves({ ...C, id: 'v68813.s1.g02.launcher-page', sourceRef: 'scripts/remote/remote-page.mjs#REMOTE_PAGE' }, () => {
    assert.match(REMOTE_PAGE, /^<!doctype html>/i);
    clean(REMOTE_PAGE, 'the remote page');
    assert.deepEqual(foreignLoads(REMOTE_PAGE), []);
  });

  /* b. what the real config serves in development. Vite is loaded from the repo's own node_modules at run time: it
     carries native bindings the test bundler cannot inline. */
  const { build, createServer }: typeof import('vite') = await import(pathToFileURL(createRequire(resolve(ROOT, 'package.json')).resolve('vite')).href);
  const vite = await createServer({ root: ROOT, configFile: CONFIG, logLevel: 'silent', appType: 'spa',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  const http = createHttpServer(vite.middlewares);
  let served = '', install = '';
  try {
    await new Promise<void>(done => http.listen(0, '127.0.0.1', () => done()));
    const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
    const get = async (path: string) => {
      const res = await fetch(base + path, { headers: { accept: 'text/html', connection: 'close' } });
      assert.equal(res.status, 200, path);
      return res.text();
    };
    served = await get('/');
    install = await get('/?install=1&platform=ios');
  } finally {
    http.closeAllConnections(); http.close();
    await vite.close();
  }
  proves({ ...C, id: 'v68813.s1.g02.dev-served', sourceRef: 'vite.config.ts -> scripts/grok-pwa-plugin.mjs (GET /)' }, () => {
    assert.ok(served.includes('/src/main.tsx') && served.includes('/__grok/manifest.webmanifest'), 'the real index, through the plugin');
    clean(served, 'GET /');
  });
  proves({ ...C, id: 'v68813.s1.g02.dev-install-page', sourceRef: 'scripts/grok-pwa-plugin.mjs#serveGrokPwa (?install=1)' }, () => {
    assert.ok(install.includes('/__grok/install/styles.css'), 'the install page');
    clean(install, 'the install page as served');
    assert.deepEqual(foreignLoads(install), []);
  });

  /* c. what the real config builds (the app itself stubbed out, nothing written), and what preview adds to it */
  const stub: Plugin = { name: 'stub-app', enforce: 'pre',
    resolveId: id => /(^|\/)src\/main\.tsx$/.test(id) ? '\0stub-app' : null,
    load: id => id === '\0stub-app' ? 'export {};' : null };
  const out = await build({ root: ROOT, configFile: CONFIG, logLevel: 'silent', plugins: [stub], build: { write: false } });
  const built = [out].flat().flatMap(o => (o as Rollup.RollupOutput).output)
    .find(f => f.fileName === 'index.html') as Rollup.OutputAsset | undefined;
  proves({ ...C, id: 'v68813.s1.g02.built', sourceRef: 'vite.config.ts build -> dist/index.html' }, () => {
    const html = String(built?.source ?? '');
    assert.ok(html.includes('/__grok/manifest.webmanifest'), 'the built index, through the plugin');
    clean(html, 'built index.html');
    assert.deepEqual(foreignLoads(html), []);
  });
  proves({ ...C, id: 'v68813.s1.g02.preview-wrap', sourceRef: 'scripts/grok-pwa-shared.mjs#createHeadInjector' }, () => {
    const injector = createHeadInjector({ host: 'wild-race.grok.me', creator: '@made-up', creatorId: '42', projectId: 'made-up' });
    const html = Buffer.concat([...injector.push(String(built?.source ?? '')), ...injector.flush()]).toString('utf8');
    assert.ok(html.includes('property="x:creator"'), 'the injector ran with the creator');
    clean(html, 'preview-wrapped index.html');
    assert.equal(html.match(/<script\b/gi)?.length ?? 0, String(built?.source ?? '').match(/<script\b/gi)?.length ?? 0, 'the wrap adds no script');
  });

  /* d. the page asks no other machine for anything while loading */
  const fonts = read('public/fonts/fonts.css');
  proves({ ...C, id: 'v68813.s1.g02.own-typefaces', sourceRef: 'index.html; public/fonts/fonts.css' }, () => {
    assert.deepEqual(foreignLoads(served), [], 'GET /');
    assert.deepEqual(foreignLoads(fonts), [], 'fonts.css');
    assert.ok(served.includes('/fonts/fonts.css'), 'the page links its own fonts');
    const files = [...fonts.matchAll(/url\(\s*['"]?([^'")]+)/g)].map(m => m[1]);
    assert.ok(files.length > 0, 'fonts.css names font files');
    for (const file of files) {
      assert.match(file, /^\/fonts\/[\w.-]+\.woff2$/);
      const path = resolve(ROOT, 'public', file.slice(1));
      assert.ok(existsSync(path), `missing ${file}`);
      assert.equal(readFileSync(path).subarray(0, 4).toString('latin1'), 'wOF2', file);
    }
  });

  /* e. nothing that ships names the banner, but the one comment that says it is gone */
  provesStatic({ claim: undefined as never, id: 'v68813.s1.g02.banner-unnamed', sourceRef: 'src/, scripts/, public/, server/' }, () => {
    const named = ['src', 'scripts', 'public', 'server'].filter(d => existsSync(resolve(ROOT, d))).flatMap(walk)
      .filter(p => /\.(tsx?|mjs|js|html)$/.test(p) && !/\.test\.mjs$|fixtures|hubFixtures\.ts$/i.test(p))
      .flatMap(p => read(p).split('\n').filter(l => l.includes('grok.com/grok-app-builder')).map(() => relative(ROOT, resolve(ROOT, p))));
    assert.deepEqual(named, ['scripts/grok-pwa-shared.mjs']);
  });

  finishEvidenceSuite('v68813-no-external-scripts');
}
main().catch(error => { console.error(error); process.exit(1); });
