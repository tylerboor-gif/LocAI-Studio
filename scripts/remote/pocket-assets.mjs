// ── scripts/remote/pocket-assets.mjs (v6.8.8.14 session 1, Gate A1) — TIA in his pocket: the Home Screen app's files ──
//
// The app is TypeScript in src/pocket/, on the same link client and the same contract as LocAI's own window (src/utils/tai/link/). It is packed
// with esbuild (Vite's own packer) into three small files when Remote access first needs it, from the sources on disk, and held in memory: there is
// no built copy to forget and none to run by mistake (as tai-home/bundle.mjs does for her mind). The phone's door (remote-tai.mjs) serves
// what is in POCKET_FILES by name and nothing else: no path is ever looked up on disk for a request.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pocketIcon } from './pocket-icon.mjs';
import { FIRST_LIGHT_PATH, FIRST_LIGHT_SOUNDS } from './first-light-files.mjs';

const GROUND = '#05070f';
export const POCKET_ENTRIES = Object.freeze({ app: 'src/pocket/main.tsx', ears: 'src/pocket/earsWorklet.ts', sw: 'src/pocket/sw.ts', /** v6.8.8.14 s3: only when a PDF is opened */ pdf: 'src/pocket/pdf.ts' });
const PDF_WORKER = 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs';
export const MANIFEST = Object.freeze({
  name: 'TIA', short_name: 'TIA', id: '/remote/', start_url: '/remote/', scope: '/remote/', display: 'standalone', orientation: 'portrait', background_color: GROUND, theme_color: GROUND,
  icons: [{ src: '/remote/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/remote/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/remote/icon-mask-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
});
const JS = 'text/javascript; charset=utf-8', PNG = 'image/png', MP3 = 'audio/mpeg', SOUNDS = 'public/audio/first-light';
/** Every file of the app, by its address. `page`: the app's own page. */
export const POCKET_FILES = Object.freeze({
  '/remote': 'page', '/remote/': 'page', '/pocket': 'page', '/pocket/': 'page',
  '/remote/app.js': JS, '/remote/app.css': 'text/css; charset=utf-8', '/remote/ears.js': JS, '/remote/sw.js': JS, '/remote/pdf.js': JS, '/remote/pdf-worker.mjs': JS, '/remote/manifest.webmanifest': 'application/manifest+json',
  '/remote/icon-180.png': PNG, '/remote/icon-192.png': PNG, '/remote/icon-512.png': PNG, '/remote/icon-mask-512.png': PNG,
  /* v6.9 s4 (Gate B4): First Light's piano and her line, each by its own name: a request never names a file on disk */ ...Object.fromEntries(FIRST_LIGHT_SOUNDS.map((n) => [`${FIRST_LIGHT_PATH}${n}.mp3`, MP3])),
});
/** What the page may do. Its scripts, styles and pictures are its own; it speaks to this Mac's own address and to no other, so that is named
 *  rather than every WebSocket there is; the one frame it holds is a sealed result from here. `host` is the request's own. */
export function pocketPolicy(host) {
  const own = /^[a-z0-9.-]{1,253}(?::\d{1,5})?$/i.test(host) ? ` wss://${host} ws://${host}` : '';
  return `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'${own}; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; frame-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}
export const POCKET_PERMISSIONS = 'camera=(self), geolocation=(), microphone=(self), publickey-credentials-create=(self), publickey-credentials-get=(self)';

/** Packs the app. Gives { text by entry, css, inputs } (`inputs`: the sources in it, for the tests). */
export async function bundlePocket({ selfRoot, entries = POCKET_ENTRIES, minify = true }) {
  const { build, stop } = await import('esbuild');
  const out = await build({ absWorkingDir: selfRoot, entryPoints: Object.entries(entries).map(([name, path]) => ({ in: path, out: name })), outdir: 'out', write: false, bundle: true, platform: 'browser', format: 'iife', target: ['safari17', 'chrome120'], jsx: 'automatic', minify, metafile: true, legalComments: 'none', logLevel: 'silent',
    loader: { '.json': 'json' }, define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' } });
  void stop?.();   // its helper process is not kept: the app is packed once
  const file = (name) => out.outputFiles.find((f) => f.path.replace(/\\/g, '/').endsWith(`/${name}`))?.text ?? '';
  return { app: file('app.js'), css: file('app.css'), ears: file('ears.js'), sw: file('sw.js'), pdf: file('pdf.js'), inputs: Object.keys(out.metafile.inputs) };
}

export function createPocket({ selfRoot, bundle = () => bundlePocket({ selfRoot }), log = () => {} }) {
  let made = null, failed = null;
  const gz = (body) => ({ body, zipped: body.length > 1400 ? gzipSync(body) : null, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"` });
  /** The sounds, as they are: an MP3 gets no smaller in a zip. One that is not there is not served, and the app is packed all the same. `all`: what the phone's worker calls the set, so it asks for them again only when one has changed. */
  function sounds() {
    const files = new Map(), all = createHash('sha256');
    for (const n of FIRST_LIGHT_SOUNDS) { try { const body = readFileSync(join(selfRoot, SOUNDS, `${n}.mp3`)); all.update(n).update(body); files.set(`${FIRST_LIGHT_PATH}${n}.mp3`, { body, zipped: null, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"` }); } catch { log(`[remote] First Light’s sound ${n}.mp3 is not there; the phone plays without it.`); } }
    return { files, all: all.digest('base64url').slice(0, 12) };
  }
  async function make() {
    const b = await bundle(), build = createHash('sha256').update(b.app).update(b.css).update(b.ears).update(b.sw).digest('base64url').slice(0, 12);
    const page = readFileSync(join(selfRoot, 'src/pocket/index.html'), 'utf8').replaceAll('%BUILD%', build), text = (s) => gz(Buffer.from(s, 'utf8')), heard = sounds();
    return { build, files: new Map([['page', text(page)], ['/remote/app.js', text(b.app)], ['/remote/app.css', text(b.css)], ['/remote/ears.js', text(b.ears)], ['/remote/sw.js', text(b.sw.replaceAll('%BUILD%', build).replaceAll('%SOUNDS%', heard.all))], ['/remote/pdf.js', text(b.pdf ?? '')], ['/remote/pdf-worker.mjs', gz(readFileSync(join(selfRoot, PDF_WORKER)))], ['/remote/manifest.webmanifest', text(JSON.stringify(MANIFEST))],
      ['/remote/icon-180.png', gz(pocketIcon(180))], ['/remote/icon-192.png', gz(pocketIcon(192))], ['/remote/icon-512.png', gz(pocketIcon(512))], ['/remote/icon-mask-512.png', gz(pocketIcon(512, 0.26))], ...heard.files]) };
  }
  const ready = () => (made ??= make().then((m) => { failed = null; return m; }, (e) => { made = null; failed = String(e?.message ?? e).split('\n')[0].slice(0, 300); log(`[remote] TIA’s iPhone app could not be packed: ${failed}`); throw e; }));
  return {
    ready, get problem() { return failed; },
    /** One of the app's files, with its headers. Null: not one of them. `unchanged`: he has it already. */
    async file(path, { host = '', accepts = '', has = '' } = {}) {
      const kind = Object.hasOwn(POCKET_FILES, path) ? POCKET_FILES[path] : null; if (!kind) return null;
      const f = (await ready()).files.get(kind === 'page' ? 'page' : path); if (!f) throw new Error(`${path} is not on this Mac`);
      const zip = !!f.zipped && /\bgzip\b/.test(accepts);
      const headers = { 'Content-Type': kind === 'page' ? 'text/html; charset=utf-8' : kind, 'Cache-Control': 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding', ...(zip ? { 'Content-Encoding': 'gzip' } : {}), 'Permissions-Policy': POCKET_PERMISSIONS,
        ...(kind === 'page' ? { 'Content-Security-Policy': pocketPolicy(host) } : { 'Content-Security-Policy': "default-src 'none'; connect-src 'self'; frame-ancestors 'none'" }), ...(path === '/remote/sw.js' ? { 'Service-Worker-Allowed': '/remote/' } : {}) };
      return has === f.tag ? { unchanged: true, headers } : { unchanged: false, headers, body: zip ? f.zipped : f.body };
    },
  };
}
