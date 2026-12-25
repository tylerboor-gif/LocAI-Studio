// ── scripts/tai-store/browser-store.mjs (v6.8.7.3 D3) — what used to live in the browser, kept on the Mac ──
//
// `.locai/tai/store/`: TAI's saved conversations (with retained look images) and TAI's preferences. They were in the
// browser's IndexedDB and localStorage; clearing site data lost them. Now the launcher holds them, so it cannot.
//
//   kv/        one file per record (text or bytes), named by the key's hash; `kv-index.json` maps keys to files with a
//              revision per key. Writes are compare-and-swap: a change names the revisions it read, and is refused
//              (409) if any moved, so the page's read–decide–write stays atomic exactly as it was in IndexedDB.
//   prefs.json TAI's `locai:tai:*` / `locai.tai.*` preferences: choices only, never content.
//   import.json the one-time copy from the browser: counts, verified; the browser copy is left untouched.
//
// v6.8.8.13 session 3 (Gate A1): TIA Home runs without a browser, so what was still in one came here too: her findings
// (`tai:analyst:`), meeting minutes (`tai:minutes:`) and five of his choices that the page read from localStorage itself. The first
// copy was made in v6.8.7.3, so each later kind is a copy of its own (`sets` in import.json), taken once and verified the same way.
//
// Only TAI's own keys are accepted. Nothing here leaves the Mac; files are 0600 in a 0700 folder.
import { mkdirSync, chmodSync, copyFileSync, readFileSync, writeFileSync, renameSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { CLOUD_PREFS_KEY, DAMAGED_RECORD } from '../zero-egress.mjs';

export const KV_PREFIXES = Object.freeze(['tai:transcript', 'tai:media:', 'tai:minutes:', 'tai:analyst:']);
/** The one-time copies that came after the first, by name. */
export const IMPORT_SETS = Object.freeze(['minutes', 'analyst', 'choices']);
export const PREF_KEY = /^locai(?:[:.]tai[:.]|:test-lab:tai:)[\w:./-]{1,120}$/;   // TAI's preferences (the behaviour text keeps its older name)
const MAX_VALUE_BYTES = 12 * 1024 * 1024, MAX_PREF_BYTES = 256 * 1024, MAX_KEYS = 20000;
const validKey = (k) => typeof k === 'string' && k.length <= 300 && /^[\w:.-]+$/.test(k) && KV_PREFIXES.some(p => k.startsWith(p));
const invalid = (m) => Object.assign(new Error(m), { code: 'invalid' });
const conflict = (m) => Object.assign(new Error(m), { code: 'conflict' });

/** `onPref(key)`: told after a preference changed. */
export function createBrowserStore({ dir, now = () => Date.now(), onPref = () => {} }) {
  mkdirSync(join(dir, 'kv'), { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* best effort */ }
  const indexPath = join(dir, 'kv-index.json'), prefsPath = join(dir, 'prefs.json'), importPath = join(dir, 'import.json');
  const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
  const writeJson = (p, v) => { const tmp = `${p}.tmp`; writeFileSync(tmp, JSON.stringify(v), { mode: 0o600 }); renameSync(tmp, p); };
  /** key → { file, kind: 'text'|'blob', mime?, bytes, rev } */
  let index = readJson(indexPath, {});
  if (!index || typeof index !== 'object' || Array.isArray(index)) index = {};
  /* v6.8.8.13 s1 (Gate 0.3). Cause: a prefs.json that could not be read counted as one never written, so a Zero-egress he
     had turned on read as off, on the page and here, with nothing said. Only a file that is not there is "never saved". A
     damaged one keeps a copy beside it (the next change writes over it), and Zero-egress's record is handed out as damaged,
     which every reader takes as on, until he chooses again. */
  function loadPrefs() {
    let raw; try { raw = readFileSync(prefsPath, 'utf8'); } catch (e) { if (e?.code === 'ENOENT') return {}; raw = null; }
    try { const v = JSON.parse(raw ?? ''); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* damaged */ }
    try { const copy = join(dir, 'prefs.damaged.json'); copyFileSync(prefsPath, copy); chmodSync(copy, 0o600); } catch { /* it cannot be read at all */ }
    return { [CLOUD_PREFS_KEY]: DAMAGED_RECORD };
  }
  const prefs = loadPrefs();
  const fileFor = (key) => join(dir, 'kv', createHash('sha256').update(key).digest('hex'));

  function read(key) {
    if (!validKey(key)) throw invalid('Not one of TIA’s records.');
    const e = index[key];
    if (!e) return { found: false, rev: null };
    const bytes = readFileSync(fileFor(key));
    return e.kind === 'blob' ? { found: true, kind: 'blob', base64: bytes.toString('base64'), mime: e.mime ?? '', rev: e.rev } : { found: true, kind: 'text', value: bytes.toString('utf8'), rev: e.rev };
  }
  const readMany = (keys) => Object.fromEntries((Array.isArray(keys) ? keys.slice(0, 64) : []).map(k => [k, read(k)]));
  function decode(w) {
    if (w === null) return null;
    if (w?.kind === 'text' && typeof w.value === 'string') { const bytes = Buffer.from(w.value, 'utf8'); if (bytes.length > MAX_VALUE_BYTES) throw invalid('That record is too large.'); return { kind: 'text', bytes }; }
    if (w?.kind === 'blob' && typeof w.base64 === 'string') { const bytes = Buffer.from(w.base64, 'base64'); if (bytes.length > MAX_VALUE_BYTES) throw invalid('That record is too large.'); return { kind: 'blob', bytes, mime: typeof w.mime === 'string' ? w.mime.slice(0, 80) : '' }; }
    throw invalid('A record is text or bytes.');
  }
  /** Compare-and-swap: `expect` names the revision read for every key touched or relied on (null: absent). */
  function update(expect, writes) {
    const exp = expect && typeof expect === 'object' ? expect : {}, w = writes && typeof writes === 'object' ? writes : {};
    for (const k of [...Object.keys(exp), ...Object.keys(w)]) if (!validKey(k)) throw invalid('Not one of TIA’s records.');
    for (const [k, rev] of Object.entries(exp)) if ((index[k]?.rev ?? null) !== (rev ?? null)) throw conflict('That record changed; read it again.');
    const decoded = Object.entries(w).map(([k, v]) => [k, decode(v)]);
    if (Object.keys(index).length + decoded.filter(([k, v]) => v && !index[k]).length > MAX_KEYS) throw invalid('TIA’s store is full.');
    const revs = {};
    for (const [k, v] of decoded) {
      if (v === null) { rmSync(fileFor(k), { force: true }); delete index[k]; revs[k] = null; continue; }
      const tmp = `${fileFor(k)}.tmp`; writeFileSync(tmp, v.bytes, { mode: 0o600 }); renameSync(tmp, fileFor(k));
      index[k] = { kind: v.kind, ...(v.kind === 'blob' ? { mime: v.mime } : {}), bytes: v.bytes.length, rev: (index[k]?.rev ?? 0) + 1 };
      revs[k] = index[k].rev;
    }
    writeJson(indexPath, index);
    return { revs };
  }
  const keys = (prefix) => Object.keys(index).filter(k => k.startsWith(String(prefix ?? ''))).sort();

  function setPref(key, value) {
    if (!PREF_KEY.test(String(key))) throw invalid('Not one of TIA’s preferences.');
    if (value == null) delete prefs[key];
    else { if (typeof value !== 'string' || value.length > MAX_PREF_BYTES) throw invalid('A preference is a short piece of text.'); prefs[key] = value; }
    writeJson(prefsPath, prefs);
    try { onPref(key); } catch { /* it is saved */ }
    return { ok: true };
  }
  const setDone = (set) => readJson(importPath, null)?.sets?.[set]?.verified === true;
  /** The one-time copy from the browser. Never overwrites what the Mac already holds; reports what it took. */
  function importFromBrowser({ prefs: p = null, kv = null, finish = null, set = null } = {}) {
    if (set !== null && !IMPORT_SETS.includes(set)) throw invalid('Not one of the copies TIA’s store takes.');
    let prefCount = 0, kvCount = 0;
    /* His choices: until now the browser's copy was the one read, so it wins here over anything older the first copy brought. */
    if (set === 'choices' && !setDone('choices') && p && typeof p === 'object') for (const k of Object.keys(p)) if (PREF_KEY.test(k) && typeof p[k] === 'string' && p[k] !== prefs[k]) delete prefs[k];
    if (p && typeof p === 'object') for (const [k, v] of Object.entries(p)) { if (!PREF_KEY.test(k) || typeof v !== 'string' || v.length > MAX_PREF_BYTES || k in prefs) continue; prefs[k] = v; prefCount++; }
    if (prefCount) writeJson(prefsPath, prefs);
    if (kv && typeof kv === 'object') for (const [k, v] of Object.entries(kv)) { if (!validKey(k) || index[k]) continue; update({}, { [k]: v }); kvCount++; }
    if (finish && typeof finish === 'object') {
      // Verify counts: every preference and record the browser listed is now held here.
      const prefKeys = (Array.isArray(finish.prefKeys) ? finish.prefKeys : []).filter(k => PREF_KEY.test(String(k))), recordKeys = (Array.isArray(finish.recordKeys) ? finish.recordKeys : []).filter(validKey);
      const have = { prefs: prefKeys.filter(k => k in prefs).length, records: recordKeys.filter(k => index[k]).length }, expected = { prefs: prefKeys.length, records: recordKeys.length };
      const verified = have.prefs === expected.prefs && have.records === expected.records;
      const done = { at: now(), prefs: expected.prefs, records: expected.records, verified: true };
      if (verified) { const was = readJson(importPath, null); writeJson(importPath, set === null ? { ...done, ...(was?.sets ? { sets: was.sets } : {}) } : { ...(was ?? {}), sets: { ...(was?.sets ?? {}), [set]: done } }); }
      return { imported: { prefs: prefCount, records: kvCount }, verified, have, expected };
    }
    return { imported: { prefs: prefCount, records: kvCount } };
  }
  const status = () => ({ import: readJson(importPath, null), prefs: Object.keys(prefs).length, records: Object.keys(index).length, bytes: Object.values(index).reduce((n, e) => n + (e.bytes ?? 0), 0), path: dir });

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/store/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/store/'.length);
    try {
      if (isGet) {
        if (p === 'status') { json(200, status()); return true; }
        if (p === 'prefs') { json(200, { prefs }); return true; }
        if (p === 'kv/keys') { json(200, { keys: keys(url.searchParams.get('prefix') ?? '') }); return true; }
        json(404, { error: 'unknown store route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, 40 * 1024 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (p === 'kv/read') { json(200, { values: readMany(body?.keys) }); return true; }
      if (p === 'kv/update') { json(200, update(body?.expect, body?.writes)); return true; }
      if (p === 'prefs/set') { json(200, setPref(body?.key, body?.value)); return true; }
      if (p === 'import') { json(200, importFromBrowser(body ?? {})); return true; }
      json(404, { error: 'unknown store route' }); return true;
    } catch (e) { json(e.code === 'invalid' ? 422 : e.code === 'conflict' ? 409 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }
  return { handle, read, readMany, update, keys, setPref, prefs: () => ({ ...prefs }), importFromBrowser, status, path: dir };
}

export const browserStoreDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'store');
