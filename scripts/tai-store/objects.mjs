// ── scripts/tai-store/objects.mjs (v6.8.7.3 D8) — objects Ty keeps from the Desk Lab, on the Mac ──
//
// `.locai/tai/objects/`: one folder per kept object, named by its id:
//   <id>/meta.json   { id, name, notes, keptAt, updatedAt, front: {bytes,width,height}, back: {…} | null }
//   <id>/front.png   the cut-out
//   <id>/back.png    the other side, when TAI saw it
// A keep is written into a temporary folder and renamed into place, so an object is either all there or not there.
// A delete removes the folder; "clear all" removes every folder. Only PNG bytes are accepted, each image at most
// MAX_IMAGE_BYTES; ids are generated here and checked on every call (no path can be named from outside).
// Never in git (`.locai/` is ignored), never sent anywhere. Files are 0600 in 0700 folders.
// v6.8.8.1 C5: <id>/shape.ply, the object's 3D copy (a SHARP scan), when Ty kept a scanned copy. Keep MOVES the scan
// file on the Mac from `.locai/tai/scans/` (the browser only names it); meta.shape holds its bytes, Gaussian count,
// source view and scannedAt. Its own cap, MAX_SHAPE_BYTES; the pictures' 12 MB cap is unchanged. A PLY header check
// (magic line `ply`, `binary_little_endian`, a vertex count) guards both the move and the GET that serves it to the stage.
import { mkdirSync, chmodSync, readFileSync, writeFileSync, renameSync, rmSync, existsSync, readdirSync, statSync, openSync, readSync, closeSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_OBJECTS = 500;
// v6.8.8 D1: a kept object keeps its turntable: up to MAX_VIEWS views beyond the front (view-01.png …, in capture
// order; meta.views says which are the turned-over set), and MAX_OBJECT_BYTES for all its pictures together.
export const MAX_VIEWS = 11, MAX_OBJECT_BYTES = 12 * 1024 * 1024;
const viewFile = (i) => `view-${String(i + 1).padStart(2, '0')}.png`;
export const MAX_NAME = 80, MAX_NOTES = 2000;
/** v6.8.8.1 C5 (Ty, 11-24): the largest 3D copy kept or served, 40 MB (Gate A's (b) scan was 9 MB; (a) 33 MB). */
export const MAX_SHAPE_BYTES = 40 * 1024 * 1024;
export const SCAN_FILE = /^scan-[0-9a-f]{16}\.ply$/;
export const SHAPE_FILE = 'shape.ply';

/** A PLY file's header: binary little-endian with a vertex count, or null. Reads at most the first 64 KB. */
export function plyHeader(path) {
  let fd = null;
  try {
    fd = openSync(path, 'r');
    const buf = Buffer.alloc(64 * 1024), n = readSync(fd, buf, 0, buf.length, 0), head = buf.subarray(0, n);
    const end = head.indexOf('end_header\n');
    if (end < 0) return null;
    const text = head.subarray(0, end).toString('latin1');
    if (!text.startsWith('ply\n') || !/^format binary_little_endian 1\.0\s*$/m.test(text)) return null;
    const m = /^element vertex (\d+)\s*$/m.exec(text);
    return m && Number(m[1]) > 0 ? { vertices: Number(m[1]), headerBytes: end + 'end_header\n'.length } : null;
  } catch { return null; } finally { if (fd != null) closeSync(fd); }
}
/** Moves a file on the Mac (a rename; across volumes a copy then delete), 0600. */
function moveFile(from, to) {
  try { renameSync(from, to); } catch (e) { if (e?.code !== 'EXDEV') throw e; copyFileSync(from, to); rmSync(from, { force: true }); }
  try { chmodSync(to, 0o600); } catch { /* best effort */ }
}
const ID = /^obj-[a-f0-9]{16}$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const invalid = (m, code = 'invalid') => Object.assign(new Error(m), { code });
export const isObjectId = (id) => typeof id === 'string' && ID.test(id);

/** PNG bytes → { width, height }, or throws `invalid`. Checks the signature and the IHDR chunk; nothing else is parsed. */
export function pngSize(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33) throw invalid('That picture is not a PNG.', 'not-png');
  if (!bytes.subarray(0, 8).equals(PNG_MAGIC) || bytes.toString('latin1', 12, 16) !== 'IHDR') throw invalid('That picture is not a PNG.', 'not-png');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width > 16384 || height > 16384) throw invalid('That picture is not a usable PNG.', 'not-png');
  return { width, height };
}
function decodeImage(v, side) {
  if (typeof v !== 'string' || !v) throw invalid(`The ${side} picture is missing.`, 'no-image');
  if (v.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) throw invalid(`The ${side} picture is over ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`, 'too-large');
  const bytes = Buffer.from(v, 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) throw invalid(`The ${side} picture is over ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`, 'too-large');
  return { bytes, ...pngSize(bytes) };
}
const cleanText = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
function cleanName(s) {
  const n = cleanText(s, MAX_NAME);
  if (!n) throw invalid('A kept object needs a name.', 'no-name');
  return n;
}

/* ── finding by name or notes ("show me my capo"): deterministic, case-insensitive ── */
const FILLER = new Set(['my', 'the', 'a', 'an', 'this', 'that', 'those', 'these', 'i', 'kept', 'saved', 'keep', 'save', 'object', 'one', 'thing', 'please', 'of', 'me', 'our', 'your']);
const stem = (w) => (w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '') : w);
export const findTokens = (s) => [...new Set((String(s ?? '').toLowerCase().replace(/[‘’']/g, '').match(/[a-z0-9]+/g) ?? []).filter(w => !FILLER.has(w)).map(stem))];
/**
 * The best kept object for a spoken query, or null. Every query word must be in the name or the notes for a match
 * (one word may be missing when the query has three or more). Name words weigh more than notes words; an exact name
 * wins outright; ties go to the most recently kept.
 */
export function bestMatch(query, objects) {
  const q = findTokens(query);
  if (!q.length) return null;
  let best = null;
  for (const o of objects) {
    const name = new Set(findTokens(o.name)), notes = new Set(findTokens(o.notes));
    const inName = q.filter(w => name.has(w)).length, inNotes = q.filter(w => !name.has(w) && notes.has(w)).length;
    if (inName + inNotes < q.length - (q.length >= 3 ? 1 : 0)) continue;
    const exact = inName === q.length && name.size === q.length;
    const score = (exact ? 1000 : 0) + inName * 10 + inNotes * 4;
    if (!best || score > best.score || (score === best.score && (o.keptAt > best.object.keptAt || (o.keptAt === best.object.keptAt && o.id < best.object.id)))) best = { object: o, score, by: inName ? 'name' : 'notes' };
  }
  return best;
}

export function createObjectStore({ dir, now = () => Date.now(), newId = () => `obj-${randomBytes(8).toString('hex')}`, scansDir = null }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* best effort */ }
  const folder = (id) => { if (!isObjectId(id)) throw invalid('That is not a kept object.', 'bad-id'); return join(dir, id); };
  const readMeta = (id) => { const p = join(folder(id), 'meta.json'); try { const m = JSON.parse(readFileSync(p, 'utf8')); return m?.id === id ? m : null; } catch { return null; } };
  const writeJson = (p, v) => { const tmp = `${p}.tmp`; writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 }); renameSync(tmp, p); };
  const ids = () => readdirSync(dir).filter(isObjectId);

  /** Metadata only, newest first. */
  const list = () => ids().map(readMeta).filter(Boolean).sort((a, b) => b.keptAt - a.keptAt || (a.id < b.id ? -1 : 1));

  /** A scratch scan named by the browser, checked: its name, the folder, its size and its PLY header. Throws `invalid`. */
  function scratchShape(shape) {
    const file = shape?.file;
    if (!scansDir || typeof file !== 'string' || !SCAN_FILE.test(file)) throw invalid('That is not a scan.', 'bad-shape');
    const p = join(scansDir, file);
    if (!existsSync(p)) throw invalid('That scan is gone (the Desk Lab stopped, or it was already kept).', 'shape-gone');
    const bytes = statSync(p).size;
    if (bytes > MAX_SHAPE_BYTES) throw invalid(`The scan is over ${MAX_SHAPE_BYTES / 1024 / 1024} MB.`, 'too-large');
    const h = plyHeader(p);
    if (!h) throw invalid('That scan is not a readable 3D file.', 'bad-shape');
    const scannedAt = Number.isFinite(shape.scannedAt) ? Math.round(shape.scannedAt) : now();
    return { path: p, meta: { bytes, gaussians: h.vertices, sourceView: 'at-rest', scannedAt } };
  }

  function keep({ name, notes = '', front, back = null, views = [], shape = null } = {}) {
    const n = cleanName(name), text = cleanText(notes, MAX_NOTES);
    const f = decodeImage(front, 'front'), b = back == null || back === '' ? null : decodeImage(back, 'back');
    if (!Array.isArray(views) || views.length > MAX_VIEWS) throw invalid(`An object keeps at most ${MAX_VIEWS} views besides its front.`, 'too-many-views');
    const vs = views.map((v, i) => ({ ...decodeImage(v?.png, `view ${i + 1}`), over: v?.over === true }));
    if (f.bytes.length + (b?.bytes.length ?? 0) + vs.reduce((a, v) => a + v.bytes.length, 0) > MAX_OBJECT_BYTES) throw invalid(`The pictures of one object are over ${MAX_OBJECT_BYTES / 1024 / 1024} MB together.`, 'too-large');
    if (ids().length >= MAX_OBJECTS) throw invalid(`There are already ${MAX_OBJECTS} kept objects; delete some first.`, 'full');
    const sh = shape ? scratchShape(shape) : null;
    let id = newId();
    if (!isObjectId(id) || existsSync(join(dir, id))) throw invalid('Could not make a new id.', 'error');
    const at = now();
    const meta = { id, name: n, notes: text, keptAt: at, updatedAt: at, front: { bytes: f.bytes.length, width: f.width, height: f.height }, back: b ? { bytes: b.bytes.length, width: b.width, height: b.height } : null,
      ...(vs.length ? { views: vs.map(v => ({ bytes: v.bytes.length, width: v.width, height: v.height, over: v.over })) } : {}), ...(sh ? { shape: sh.meta } : {}) };
    const tmp = join(dir, `.tmp-${id}`);
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { mode: 0o700 });
    try {
      writeFileSync(join(tmp, 'front.png'), f.bytes, { mode: 0o600 });
      if (b) writeFileSync(join(tmp, 'back.png'), b.bytes, { mode: 0o600 });
      vs.forEach((v, i) => writeFileSync(join(tmp, viewFile(i)), v.bytes, { mode: 0o600 }));
      writeFileSync(join(tmp, 'meta.json'), JSON.stringify(meta), { mode: 0o600 });
      if (sh) moveFile(sh.path, join(tmp, SHAPE_FILE));   // last: a keep that fails before this leaves the scan where it was
      renameSync(tmp, join(dir, id));
    } catch (e) {
      if (sh && existsSync(join(tmp, SHAPE_FILE)) && !existsSync(sh.path)) { try { moveFile(join(tmp, SHAPE_FILE), sh.path); } catch { /* gone with the folder */ } }
      rmSync(tmp, { recursive: true, force: true }); throw e;
    }
    return { object: meta };
  }

  /** v6.8.8.1 C5: a scan made after the object was kept: the scratch scan moves into its folder as shape.ply (replacing
   *  one it had). */
  function attachShape(id, shape) {
    const meta = readMeta(id);
    if (!meta) throw invalid('That kept object is not here.', 'not-found');
    const sh = scratchShape(shape), next = { ...meta, shape: sh.meta, updatedAt: now() };
    moveFile(sh.path, join(folder(id), SHAPE_FILE));
    writeJson(join(folder(id), 'meta.json'), next);
    return { object: next };
  }

  /** The path of a kept object's 3D copy, checked (size and header), or null. */
  function shapePath(id) {
    const meta = readMeta(id), p = meta?.shape ? join(folder(id), SHAPE_FILE) : null;
    if (!p || !existsSync(p) || statSync(p).size > MAX_SHAPE_BYTES || !plyHeader(p)) return null;
    return p;
  }

  /** Metadata and the picture bytes (base64), or null. */
  function get(id) {
    const meta = readMeta(id);
    if (!meta) return null;
    const front = readFileSync(join(folder(id), 'front.png')).toString('base64');
    const back = meta.back && existsSync(join(folder(id), 'back.png')) ? readFileSync(join(folder(id), 'back.png')).toString('base64') : null;
    // the turntable: every view whose file is there, in capture order (a missing file drops that view, never the object)
    const views = (Array.isArray(meta.views) ? meta.views : []).slice(0, MAX_VIEWS).map((v, i) => existsSync(join(folder(id), viewFile(i))) ? { png: readFileSync(join(folder(id), viewFile(i))).toString('base64'), over: v?.over === true } : null).filter(Boolean);
    return { object: meta, front, back, views };
  }

  function update(id, { name, notes } = {}) {
    const meta = readMeta(id);
    if (!meta) throw invalid('That kept object is not here.', 'not-found');
    const next = { ...meta, ...(name !== undefined ? { name: cleanName(name) } : {}), ...(notes !== undefined ? { notes: cleanText(notes, MAX_NOTES) } : {}), updatedAt: now() };
    writeJson(join(folder(id), 'meta.json'), next);
    return { object: next };
  }

  function find(query) {
    const best = bestMatch(query, list());
    return best ? { found: true, object: best.object, by: best.by } : { found: false };
  }

  /** Removes the object's folder; `filesLeft` is checked on disk afterwards. */
  function remove(id) {
    const p = folder(id), was = existsSync(p);
    rmSync(p, { recursive: true, force: true });
    return { removed: was, filesLeft: existsSync(p) ? readdirSync(p).length || 1 : 0 };
  }

  /** Removes every kept object (and anything half-written). */
  function clear() {
    let removed = 0;
    for (const e of readdirSync(dir)) {
      if (isObjectId(e)) removed++;
      if (isObjectId(e) || e.startsWith('.tmp-')) rmSync(join(dir, e), { recursive: true, force: true });
    }
    return { removed, filesLeft: readdirSync(dir).filter(e => isObjectId(e) || e.startsWith('.tmp-')).length };
  }

  /** Whether any file of this object is still on disk (for the probe: "files gone"). */
  const filesOnDisk = (id) => existsSync(folder(id));

  const status = () => {
    const all = list();
    let bytes = 0;
    for (const o of all) for (const f of ['front.png', 'back.png', 'meta.json', SHAPE_FILE, ...(Array.isArray(o.views) ? o.views : []).map((_, i) => viewFile(i))]) { try { bytes += statSync(join(dir, o.id, f)).size; } catch { /* absent */ } }
    return { count: all.length, bytes, path: dir };
  };

  async function handle(url, req, json, res = null) {
    if (!url.pathname.startsWith('/tai/objects/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/objects/'.length);
    try {
      if (isGet) {
        if (p === 'status') { json(200, status()); return true; }
        if (p === 'list') { json(200, { objects: list() }); return true; }
        // v6.8.8.1 C5: a kept object's 3D copy for the stage (raw bytes, this Mac only); a scratch scan is served by the
        // native route /tai/native/shape/file while the Desk Lab runs.
        if (p === 'shape') {
          const sp = isObjectId(url.searchParams.get('id')) ? shapePath(url.searchParams.get('id')) : null;
          if (!sp || !res) { json(404, { error: 'That kept object has no 3D copy.', code: 'no-shape' }); return true; }
          sendShape(res, sp); return true;
        }
        json(404, { error: 'unknown objects route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, Math.max(Math.ceil(MAX_IMAGE_BYTES / 3) * 8, Math.ceil(MAX_OBJECT_BYTES / 3) * 4 + MAX_VIEWS * 64) + 64 * 1024);
      if (error) { json(error === 'too-large' ? 413 : 400, { error: 'Bad or oversized request.', code: error }); return true; }
      if (p === 'keep') { json(200, keep(body ?? {})); return true; }
      if (p === 'attach-shape') { json(200, attachShape(body?.id, body?.shape)); return true; }
      if (p === 'get') { const r = get(body?.id); if (!r) json(404, { error: 'That kept object is not here.', code: 'not-found' }); else json(200, r); return true; }
      if (p === 'update') { json(200, update(body?.id, body ?? {})); return true; }
      if (p === 'find') { json(200, find(body?.query)); return true; }
      if (p === 'delete') { json(200, remove(body?.id)); return true; }
      if (p === 'clear') { if (body?.all !== true) { json(422, { error: 'Clearing needs { all: true }.', code: 'confirm' }); return true; } json(200, clear()); return true; }
      json(404, { error: 'unknown objects route' }); return true;
    } catch (e) { json(e.code === 'not-found' ? 404 : e.code && e.code !== 'error' ? 422 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }

  return { handle, keep, attachShape, shapePath, list, get, update, find, remove, clear, status, filesOnDisk, path: dir };
}

/** Streams one checked PLY file as raw bytes (never cached, this Mac only). */
export function sendShape(res, path) {
  const bytes = readFileSync(path);
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': bytes.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(bytes);
}

export const objectsDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'objects');
