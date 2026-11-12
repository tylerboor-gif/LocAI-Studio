// ── scripts/tai-native/browser-fixtures.mjs (v6.8.7.1 Gate 1) — LocAI Browser's fixture pages on loopback ──
//
// Serves tests/support/fixtures/browser/*.html on 127.0.0.1 (a random port), plus two routes that are not pages:
//   /download        a file sent as an attachment (LocAI Browser must refuse it)
//   /redirect-http   an https-only browser must refuse a redirect to http (here: to a non-loopback http address)
// The `http-only` fixture is an http address that is not loopback, so it is refused before anything is fetched.
// Used by browser-sim.mjs (the real app on the hosted Mac), the probe and the Linux twin tests. Nothing leaves the Mac.
// v6.8.7.1 Gate 3: the fixture search engines (engine-<id>.html) are served from a SECOND loopback port, `engineBase`,
// so their result links (to the news pages on `base`) are external to the engine, as on the real web. `{{PAGES}}` in
// a page becomes `base` (and `{{PAGES_ENC}}` its URL-encoded form, for DuckDuckGo-style redirect links).
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Beside this script, or (when a test bundles it elsewhere) under the working folder.
const ROOT = [join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', 'support', 'fixtures', 'browser'), join(process.cwd(), 'tests', 'support', 'fixtures', 'browser')].find(existsSync);
export const FIXTURE_PAGES = Object.freeze(readdirSync(ROOT).filter(f => f.endsWith('.html')).map(f => f.replace(/\.html$/, '')).sort());
export const HTTP_ONLY_URL = 'http://fixture.example.invalid/';

export function startFixtureServer({ port = 0 } = {}) {
  const hits = [];
  let base = '';
  const handler = (req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    hits.push(path);
    if (path === '/download') { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="fixture.bin"' }); res.end(Buffer.alloc(64, 1)); return; }
    if (path === '/redirect-http') { res.writeHead(302, { Location: HTTP_ONLY_URL }); res.end(); return; }
    const name = path.replace(/^\//, '').replace(/\.html$/, '');
    if (!FIXTURE_PAGES.includes(name)) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>Not found</title><p>Not a fixture.</p>'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(readFileSync(join(ROOT, `${name}.html`), 'utf8').replaceAll('{{PAGES_ENC}}', encodeURIComponent(base)).replaceAll('{{PAGES}}', base));
  };
  const server = createServer(handler), engines = createServer(handler);
  const listen = (srv, p) => new Promise(r => srv.listen(p, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));
  return Promise.all([listen(server, port), listen(engines, 0)]).then(([b, engineBase]) => {
    base = b;
    return {
      base, engineBase, url: (name) => `${base}/${name}.html`, engineUrl: (id, q = '') => `${engineBase}/engine-${id}.html?q=${encodeURIComponent(q)}`, hits,
      close: () => Promise.all([new Promise(r => server.close(() => r())), new Promise(r => engines.close(() => r()))]).then(() => undefined),
    };
  });
}
