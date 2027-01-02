// ── scripts/remote/link-tickets.mjs (v6.8.8.13 session 4, Gate A3.6) — one file, or one finished page, for one phone, for two minutes ──
//
// A phone's picture view, PDF view or sandboxed frame can carry no signature, so what it opens is a ticket: 256 random bits, made for one
// paired device on its open link, good for two minutes, and from the address that link came from. It names nothing: no path is ever
// accepted, and a file is read again through his Shelf (its folder's permission, links, exclusions) each time it is asked for.
import { randomBytes } from 'node:crypto';
import { LINK } from './tia-link-protocol.mjs';
import { sealPage } from './sealed-lockdown.mjs';

const PLAIN = 'text/plain; charset=utf-8';
/* v6.8.8.14 s3 (A1, A2): what the phone may read there, by the name alone. Anything a page or a program is made of is plain text here, never run: a file of
   the Hub's with a page in it opens as its words, and only a sealed result (`run`) opens as a page. */
const TYPES = { txt: PLAIN, text: PLAIN, md: PLAIN, markdown: PLAIN, csv: PLAIN, tsv: PLAIN, json: PLAIN, jsonl: PLAIN, yaml: PLAIN, yml: PLAIN, toml: PLAIN, xml: PLAIN, svg: PLAIN, html: PLAIN, htm: PLAIN, css: PLAIN, js: PLAIN, mjs: PLAIN, jsx: PLAIN, ts: PLAIN, tsx: PLAIN, py: PLAIN, sh: PLAIN, sql: PLAIN, swift: PLAIN, log: PLAIN,
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const endOf = (name) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
export const typeOfFile = (name) => TYPES[endOf(name)] ?? 'application/octet-stream';
/** How the phone shows it: markdown, text, image, pdf, word, or other (iOS opens that one). */
export const kindOfFile = (name) => { const e = endOf(name), t = typeOfFile(name); return e === 'md' || e === 'markdown' ? 'markdown' : t === PLAIN ? 'text' : t.startsWith('image/') ? 'image' : e === 'pdf' ? 'pdf' : e === 'docx' ? 'word' : 'other'; };
/** The frame a finished page runs in: its own scripts and styles, nothing else; no network, no page in it, no form that goes anywhere, no
 *  camera or microphone. X-Frame-Options is left out for this one answer only, or the frame could not show it.
 *  v6.8.8.14 s2 (Gate 0.1): what a header can say against WebRTC is said (`Connection-Allowlist` holds in Chromium 152 and later, `webrtc 'block'`
 *  nowhere yet), and every page is served with the lockdown first in it (sealed-lockdown.mjs), which is what holds in Safari today. */
export const RUN_HEADERS = Object.freeze({
  'Content-Security-Policy': "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default",
  'Connection-Allowlist': '()', 'X-DNS-Prefetch-Control': 'off',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Type': 'text/html; charset=utf-8',
});
const FILE_HEADERS = Object.freeze({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'", 'Accept-Ranges': 'bytes' });
export const TICKET_PATH = /^\/link\/v1\/(file|run)\/([A-Za-z0-9_-]{43})$/;

/** The one range a request asks for: null (all of it), {from, to}, or 'bad' (nothing of it is in the file). Several ranges: all of it. */
export function rangeOf(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return from >= size || (!m[1] && Number(m[2]) === 0) ? 'bad' : from > to ? null : { from, to };
}

const SLICE = 128 * 1024;
/** Sends in pieces and asks before each whether it still may, so a download that has begun ends with the permission for it. */
async function pour(res, bytes, may) {
  for (let i = 0; i < bytes.length; i += SLICE) {
    if (!may()) { const s = res.socket; if (s?.resetAndDestroy) s.resetAndDestroy(); else res.destroy(); return; }
    if (!res.write(bytes.subarray(i, i + SLICE))) await new Promise((r) => { const on = () => { clearInterval(look); res.off('drain', on); res.off('close', on); r(); }, look = setInterval(() => { if (!may()) on(); }, 250); look.unref?.(); res.on('drain', on); res.on('close', on); });
    if (res.destroyed) return;
  }
  res.end();
}
/** Pictures held in memory for phones, all together. */
const HELD_BYTES = 48 * 1024 * 1024;
export function createTickets({ now = () => Date.now(), ttlMs = LINK.ticketMs, readFile, opened = () => {}, deviceOk }) {
  const tickets = new Map();   // ticket → { kind, deviceId, address, expiresAt, … }
  const tidy = () => { for (const [k, t] of tickets) if (now() >= t.expiresAt) tickets.delete(k); while (tickets.size > 200) tickets.delete(tickets.keys().next().value);
    // What is held here in memory is the newest few pictures, never a gallery's worth.
    let held = 0; for (const [k, t] of [...tickets].reverse()) if (t.data && (held += t.data.length) > HELD_BYTES) tickets.delete(k); };
  const issue = (t) => { tidy(); const ticket = randomBytes(32).toString('base64url'), expiresAt = now() + ttlMs; tickets.set(ticket, { ...t, expiresAt, first: true }); if (t.data) tidy(); return { ticket, url: `/link/v1/${t.kind}/${ticket}`, expiresAt }; };
  return {
    file: (o) => issue({ kind: 'file', ...o }), /** v6.8.8.14 s2 (B1): bytes LocAI's window gave for this phone (a Gallery picture), held here for those two minutes only */ bytes: (o) => issue({ kind: 'file', ...o }), run: (o) => issue({ kind: 'run', ...o }),
    dropDevice(deviceId) { for (const [k, t] of tickets) if (!deviceId || t.deviceId === deviceId) tickets.delete(k); },
    size: () => tickets.size,
    /** Answers GET /link/v1/file/<ticket> and /run/<ticket>. Whose request it is (login, remote access, Zero-egress) was asked before. */
    async serve(req, res, kind, ticket, address) {
      const refuse = (code, error) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify({ error })); };
      const t = tickets.get(ticket);
      // One answer for every way it can be wrong: it says nothing about what exists.
      const may = () => deviceOk(t.deviceId) && t.still?.() !== false;   // `still` (v6.9 S1): what allowed it may be taken back meanwhile, also while it is being sent
      if (!t || t.kind !== kind || now() >= t.expiresAt || !may() || (t.address && address !== t.address)) return refuse(404, 'That link has ended. Open it again from TIA.');
      if (kind === 'run') { const body = Buffer.from(sealPage(t.html), 'utf8'); if (t.first) { t.first = false; opened(t); } res.writeHead(200, { ...RUN_HEADERS, 'Content-Length': body.length }); return pour(res, body, () => deviceOk(t.deviceId)); }
      const got = t.data ? { code: 200, body: { bytes: t.data } } : await readFile(t.shelfId, t.rel);
      if (got.code !== 200) return refuse(got.code === 404 ? 404 : 403, got.body?.error ?? 'That file cannot be read now.');
      if (now() >= t.expiresAt || !may()) return refuse(404, 'That link has ended. Open it again from TIA.');   // asked again after the read
      const bytes = got.body.bytes ?? Buffer.from(got.body.base64, 'base64'), type = t.type ?? typeOfFile(t.name), range = rangeOf(req.headers.range, bytes.length);
      if (t.first) { t.first = false; opened(t); }
      const headers = { ...FILE_HEADERS, 'Content-Type': type, 'Content-Disposition': `${type.startsWith('text/') || type === 'application/pdf' || /^(?:image|video)\//.test(type) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(t.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}` };
      if (range === 'bad') { res.writeHead(416, { ...headers, 'Content-Range': `bytes */${bytes.length}`, 'Content-Length': 0 }); res.end(); return; }
      const part = range ? bytes.subarray(range.from, range.to + 1) : bytes;
      res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': part.length, ...(range ? { 'Content-Range': `bytes ${range.from}-${range.to}/${bytes.length}` } : {}) });
      return pour(res, part, may);
    },
  };
}
