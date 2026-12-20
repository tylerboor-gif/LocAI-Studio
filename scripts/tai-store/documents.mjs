// ── scripts/tai-store/documents.mjs (v6.8.8.9 session 3, Gate D2) — a draft she keeps ─────────────────────────────────
// One record per document (D2.1): its id, the original's path, each version she wrote (its path, when, how many parts
// changed) and when it was last touched. Kept in `.locai/tai/documents/records.json` across conversations, so "make the
// second bullet shorter" three turns (or three conversations) later lands on the same file.
// A conversation knows its open draft (D2.2): the document its last read, edit or new file was about. A later turn's edit
// of that document lands on its newest version, never on the original or an older copy.
// Paths and numbers only; never a part's text.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const DOCUMENT_RECORDS_MAX = 500;
export const OPEN_DRAFTS_MAX = 200;
export const VERSIONS_MAX = 100;

export function createDocumentStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'records.json');
  let state = { version: 1, records: [], drafts: {} };
  try { if (existsSync(file)) { const j = JSON.parse(readFileSync(file, 'utf8')); if (Array.isArray(j?.records)) state = { version: 1, records: j.records, drafts: j.drafts && typeof j.drafts === 'object' ? j.drafts : {} }; } }
  catch { /* a damaged file starts empty; the files themselves are untouched */ }
  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 }); renameSync(tmp, file);
  };
  const newest = (r) => r.versions.at(-1)?.path ?? r.original;
  /** The record that holds this path, as its original or one of its versions. */
  const recordOf = (path) => state.records.find((r) => r.original === path || r.versions.some((v) => v.path === path)) ?? null;
  const byId = (id) => state.records.find((r) => r.id === id) ?? null;
  const open = (conversation, id) => {
    if (!conversation) return;
    state.drafts[String(conversation).slice(0, 120)] = { id, at: now() };
    const keys = Object.keys(state.drafts);
    if (keys.length > OPEN_DRAFTS_MAX) for (const k of keys.sort((a, b) => state.drafts[a].at - state.drafts[b].at).slice(0, keys.length - OPEN_DRAFTS_MAX)) delete state.drafts[k];
  };
  const trim = () => { if (state.records.length > DOCUMENT_RECORDS_MAX) state.records = [...state.records].sort((a, b) => b.touchedAt - a.touchedAt).slice(0, DOCUMENT_RECORDS_MAX); };
  const view = (r) => (r ? { id: r.id, original: r.original, newest: newest(r), versions: r.versions.map((v) => ({ ...v })), createdAt: r.createdAt, touchedAt: r.touchedAt, ...(r.made ? { made: true } : {}) } : null);

  return {
    /** A document was read or opened in a conversation: its record (made on first sight), and the conversation's draft. */
    opened(path, conversation) {
      let r = recordOf(path);
      if (!r) { r = { id: `doc-${now().toString(36)}-${randomBytes(3).toString('hex')}`, original: path, versions: [], createdAt: now(), touchedAt: now() }; state.records.push(r); trim(); }
      r.touchedAt = now(); open(conversation, r.id); save();
      return view(r);
    },
    /** A copy was written from `from` (the original or a version): a new version of the same record. */
    wrote(from, path, partsChanged, conversation) {
      let r = recordOf(from);
      if (!r) { r = { id: `doc-${now().toString(36)}-${randomBytes(3).toString('hex')}`, original: from, versions: [], createdAt: now(), touchedAt: now() }; state.records.push(r); }
      r.versions.push({ path, at: now(), partsChanged: Number.isFinite(partsChanged) ? partsChanged : null });
      if (r.versions.length > VERSIONS_MAX) r.versions = r.versions.slice(-VERSIONS_MAX);
      r.touchedAt = now(); open(conversation, r.id); trim(); save();
      return view(r);
    },
    /** She made a new file: its record, with the file as its original. */
    made(path, conversation) {
      const r = { id: `doc-${now().toString(36)}-${randomBytes(3).toString('hex')}`, original: path, versions: [], createdAt: now(), touchedAt: now(), made: true };
      state.records.push(r); open(conversation, r.id); trim(); save();
      return view(r);
    },
    /** The conversation's open draft (its record, with the newest version's path), or null. */
    draft(conversation) { const d = conversation ? state.drafts[String(conversation).slice(0, 120)] : null; return d ? view(byId(d.id)) : null; },
    /** D2.2: the file an edit of `path` should land on: the newest version of the document `path` belongs to. */
    newestOf(path) { const r = recordOf(path); return r ? newest(r) : path; },
    record(id) { return view(byId(id)); },
    list() { return state.records.map(view); },
  };
}
