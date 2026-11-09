// ── scripts/tai-store/memory.mjs (v6.8.5 M7) — TAI's one master memory, launcher-side ──
//
// `.locai/tai/memory/memory.sqlite` (node:sqlite) implements MemoryContract v1 (src/utils/tai/contracts/memory.ts):
// TAI's own memory family, independent of any brain, so it survives clearing Chrome's site data. Every change is also
// journalled to `memory.export.jsonl` (the fallback while node:sqlite is experimental); deleting a memory rewrites the
// journal without its text, so a delete is a delete.
//
// Embeddings are model-tagged. Ranking uses only vectors from the current model; changing the backend (or a macOS
// update changing the Apple model's revision) re-indexes instead of mixing vectors. The "apple-nl" backend is computed
// here through LocAI Senses (under the owner's Language consent); "keyword" needs nothing; a browser backend posts its
// own vectors. Search falls back to keywords, labelled as such, whenever vectors are missing.
//
// The "TAI learned" log records what TAI learned and every correction and deletion; a deletion scrubs the text there too.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { openStore } from './sqlite.mjs';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';

export const MEMORY_KINDS = Object.freeze(['fact', 'preference', 'person', 'event', 'note']);
export const MEMORY_SOURCES = Object.freeze(['owner', 'tai-learned', 'imported', 'tai-verified']);
// v6.8.6.2 Gate E: a `tai-verified` memory is a verified outcome. Only LocAI's verifier writes one (`by: 'verifier'`), and
// only citing an Activity Ledger entry whose current outcome is verified (`isVerifiedActivity`). Anything else is refused.
export const MEMORY_BACKENDS = Object.freeze(['apple-nl', 'keyword', 'browser']);
const MAX_TEXT = 2000, MAX_MEMORIES = 10000, EMBED_BATCH = 32;

const MIGRATIONS = [
  (db) => db.exec(`
    CREATE TABLE memories (id TEXT PRIMARY KEY, text TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL, deleted_at INTEGER, source_refs TEXT NOT NULL DEFAULT '[]', import_key TEXT UNIQUE);
    CREATE TABLE vectors (memory_id TEXT NOT NULL, model TEXT NOT NULL, dim INTEGER NOT NULL, vector TEXT NOT NULL, text_hash TEXT NOT NULL, PRIMARY KEY (memory_id, model));
    CREATE TABLE learned (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, memory_id TEXT NOT NULL, before TEXT, after TEXT, by TEXT NOT NULL, turn_ref TEXT);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE INDEX memories_live ON memories(deleted_at, updated_at);`),
];

const sha = (s) => createHash('sha256').update(s).digest('hex');
const words = (s) => String(s).toLowerCase().match(/[a-z0-9']+/g)?.filter(w => w.length > 2 && !STOP.has(w)) ?? [];
const STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'you', 'your', 'are', 'was', 'what', 'who', 'how', 'when', 'where', 'his', 'her', 'its', 'our', 'has', 'have', 'did', 'does', 'owner', 'said', 'tai']);
const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
const invalid = (m) => Object.assign(new Error(m), { code: 'invalid' });

/** Entries of a browser memory file: paragraphs or bullets, without the app's header and signatures. */
export function memoryFileEntries(body) {
  const clean = String(body).replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '');
  return clean.split(/\n\s*\n|\n(?=\s*[-*•]\s)/).map(e => e.replace(/^\s*[-*•]\s*/, '').replace(/\n\s*[—-]\s*\S.*\d{4}-\d{2}-\d{2}.*$/m, '').replace(/\s+/g, ' ').trim())
    .filter(e => e.length >= 3 && e.length <= MAX_TEXT && !/^\*?\(empty\)\*?$/i.test(e));
}

/**
 * @param embedder optional { embed(sentences, signal?) → Promise<{ vectors, model }> } (apple-nl through LocAI Senses).
 */
/** v6.8.6.5 Gate 5: how long recall waits for its query embedding before answering by keyword (and saying so). */
export const QUERY_EMBED_WAIT_MS = 600;
/** How long background indexing yields between batches while a query waits (its fairness bound: indexing still finishes). */
export const INDEX_YIELD_MAX_MS = 2000;
export function createMemoryStore({ dir, now = () => Date.now(), embedder = null, log = () => {}, isVerifiedActivity = () => false, queryWaitMs = QUERY_EMBED_WAIT_MS, indexYieldMaxMs = INDEX_YIELD_MAX_MS }) {
  const store = openStore(dir, 'memory', MIGRATIONS);
  const { db } = store;
  const setting = (k, d) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; };
  const setSetting = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v));
  const row = (r) => r && ({ id: r.id, text: r.text, kind: r.kind, source: r.source, createdAt: r.created_at, updatedAt: r.updated_at, sourceRefs: JSON.parse(r.source_refs), ...(r.deleted_at ? { deletedAt: r.deleted_at } : {}) });
  const journal = (op, data) => store.jsonl({ at: now(), op, ...data });
  const backend = () => setting('backend', embedder ? 'apple-nl' : 'keyword');
  const currentModel = () => setting('model', null);
  let indexing = null;

  function get(id) { return row(db.prepare('SELECT * FROM memories WHERE id = ?').get(String(id))) ?? null; }
  function list({ includeDeleted = false, limit = 500 } = {}) {
    return db.prepare(`SELECT * FROM memories ${includeDeleted ? '' : 'WHERE deleted_at IS NULL'} ORDER BY updated_at DESC LIMIT ?`).all(Math.max(1, Math.min(Number(limit) || 500, MAX_MEMORIES))).map(row);
  }
  function learnedLog(limit = 100) {
    return db.prepare('SELECT * FROM learned ORDER BY id DESC LIMIT ?').all(Math.max(1, Math.min(limit, 1000))).map(r => ({ id: r.id, at: r.at, action: r.action, memoryId: r.memory_id, before: r.before, after: r.after, by: r.by, turnRef: r.turn_ref }));
  }
  const logLearned = (action, memoryId, before, after, by, turnRef = null) => db.prepare('INSERT INTO learned (at, action, memory_id, before, after, by, turn_ref) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now(), action, memoryId, before, after, by, turnRef);

  function validate(m) {
    const text = String(m?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > MAX_TEXT) throw invalid(`A memory needs 1–${MAX_TEXT} characters.`);
    const kind = MEMORY_KINDS.includes(m?.kind) ? m.kind : 'note';
    const source = MEMORY_SOURCES.includes(m?.source) ? m.source : null;
    if (!source) throw invalid(`source must be one of ${MEMORY_SOURCES.join(', ')}.`);
    const refs = Array.isArray(m?.sourceRefs) ? m.sourceRefs.filter(r => typeof r === 'string' && r.length <= 200).slice(0, 20) : [];
    return { text, kind, source, refs };
  }

  function put(m, { by = 'owner', turnRef = null } = {}) {
    const v = validate(m);
    if (v.source === 'tai-verified') {
      if (by !== 'verifier') throw invalid('Only LocAI’s verifier writes a verified-outcome memory.');
      const cited = v.refs.filter(r => r.startsWith('activity:')).map(r => r.slice('activity:'.length));
      if (!cited.length || !cited.every(id => isVerifiedActivity(id) === true)) throw invalid('A verified-outcome memory must cite an Activity entry that was verified.');
    } else if (by === 'verifier') throw invalid('The verifier writes only verified-outcome memories.');
    if (db.prepare('SELECT COUNT(*) AS n FROM memories WHERE deleted_at IS NULL').get().n >= MAX_MEMORIES) throw invalid('TAI memory is full (10,000 memories).');
    const importKey = typeof m?.importKey === 'string' ? m.importKey.slice(0, 80) : null;
    if (importKey) { const dup = db.prepare('SELECT id FROM memories WHERE import_key = ?').get(importKey); if (dup) return { memory: get(dup.id), duplicate: true }; }
    // The same words already remembered (and not deleted) are not stored twice.
    const same = db.prepare('SELECT id FROM memories WHERE deleted_at IS NULL AND lower(text) = lower(?)').get(v.text);
    if (same) return { memory: get(same.id), duplicate: true };
    const id = typeof m?.id === 'string' && /^[\w-]{6,64}$/.test(m.id) ? m.id : `mem-${randomBytes(8).toString('hex')}`, t = now();
    db.prepare('INSERT INTO memories (id, text, kind, source, created_at, updated_at, source_refs, import_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, v.text, v.kind, v.source, t, t, JSON.stringify(v.refs), importKey);
    if (v.source === 'tai-learned' || v.source === 'tai-verified') logLearned('learned', id, null, v.text, by, turnRef);
    const memory = get(id);
    journal('put', { memory });
    scheduleIndex([memory]);
    return { memory, duplicate: false };
  }

  function update(id, patch, { by = 'owner' } = {}) {
    const before = get(id);
    if (!before || before.deletedAt) throw invalid('No such memory.');
    if (before.source === 'tai-verified') throw invalid('A verified outcome is not edited; delete it instead (its Activity entry stays).');
    const v = validate({ ...before, ...patch, source: before.source });
    db.prepare('UPDATE memories SET text = ?, kind = ?, updated_at = ? WHERE id = ?').run(v.text, v.kind, now(), id);
    if (v.text !== before.text) db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(id);
    logLearned('corrected', id, before.text, v.text, by);
    const memory = get(id);
    journal('update', { memory });
    scheduleIndex([memory]);
    return memory;
  }

  /** A delete is a delete: the text leaves the store, the vectors, the learned log and the journal. */
  function remove(id, { by = 'owner' } = {}) {
    const before = get(id);
    if (!before || before.deletedAt) return { removed: false };
    db.exec('BEGIN');
    try {
      db.prepare("UPDATE memories SET text = '', deleted_at = ?, updated_at = ? WHERE id = ?").run(now(), now(), id);   // import_key kept: re-importing never brings it back
      db.prepare('DELETE FROM vectors WHERE memory_id = ?').run(id);
      db.prepare('UPDATE learned SET before = NULL, after = NULL WHERE memory_id = ?').run(id);
      logLearned('deleted', id, null, null, by);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    if (existsSync(store.jsonlPath)) {
      const kept = readFileSync(store.jsonlPath, 'utf8').split('\n').filter(Boolean).filter(l => { try { return JSON.parse(l).memory?.id !== id; } catch { return true; } });
      writeFileSync(store.jsonlPath, kept.map(l => l + '\n').join(''), { mode: 0o600 });
    }
    journal('delete', { id });
    return { removed: true };
  }

  // ── embeddings ──────────────────────────────────────────────────────────────────────────────────
  function vectorsFor(model) {
    const out = new Map();
    for (const r of db.prepare('SELECT v.memory_id, v.vector FROM vectors v JOIN memories m ON m.id = v.memory_id WHERE v.model = ? AND m.deleted_at IS NULL').all(model)) out.set(r.memory_id, JSON.parse(r.vector));
    return out;
  }
  function putVectors(model, items) {
    if (typeof model !== 'string' || !model || model.length > 120) throw invalid('Vectors need a model tag.');
    const ins = db.prepare('INSERT INTO vectors (memory_id, model, dim, vector, text_hash) VALUES (?, ?, ?, ?, ?) ON CONFLICT(memory_id, model) DO UPDATE SET dim = excluded.dim, vector = excluded.vector, text_hash = excluded.text_hash');
    let n = 0;
    for (const it of items ?? []) {
      const m = get(it?.id);
      if (!m || m.deletedAt || !Array.isArray(it.vector) || !it.vector.length || it.vector.length > 4096 || !it.vector.every(Number.isFinite)) continue;
      ins.run(m.id, model, it.vector.length, JSON.stringify(it.vector), sha(m.text)); n++;
    }
    return n;
  }
  /* v6.8.6.5 Gate 5 — live recall beats background indexing on the one shared embedder (LocAI Senses).
     · A query embedding is shared by identical concurrent queries (deduplicated).
     · Indexing yields between batches while a query is waiting (bounded by indexYieldMaxMs, so indexing still finishes).
     · Recall waits at most queryWaitMs for its query embedding; then it answers by keyword and says so. A batch already
       sent to the embedder is never cut off halfway. */
  let queriesWaiting = 0;
  const queryInflight = new Map();
  const prio = { queries: 0, queryWaitMs: [], keywordFallbacks: 0, indexYields: 0, indexYieldMs: 0 };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  function embedQuery(q) {
    let p = queryInflight.get(q);
    if (!p) {
      queriesWaiting++;
      p = embedder.embed([q]).finally(() => { queriesWaiting--; queryInflight.delete(q); });
      queryInflight.set(q, p);
    }
    return p;
  }
  async function yieldToQueries() {
    if (!queriesWaiting) return;
    const t0 = now(); prio.indexYields++;
    while (queriesWaiting && now() - t0 < indexYieldMaxMs) await sleep(5);
    prio.indexYieldMs += now() - t0;
  }
  const priorityStats = () => {
    const w = [...prio.queryWaitMs].sort((a, b) => a - b), pct = (q) => w.length ? w[Math.min(w.length - 1, Math.floor(q * w.length))] : null;
    return { queries: prio.queries, queryWaitP50Ms: pct(0.5), queryWaitP95Ms: pct(0.95), keywordFallbacks: prio.keywordFallbacks, indexYields: prio.indexYields, indexYieldMs: prio.indexYieldMs, queryWaitBoundMs: queryWaitMs };
  };

  /** Embed what the current apple-nl model has not embedded yet. A new model tag re-indexes everything. */
  async function index(memories = null) {
    if (backend() !== 'apple-nl' || !embedder) return { indexed: 0 };
    const model = currentModel();
    const todo = (memories ?? list({ limit: MAX_MEMORIES })).filter(m => !m.deletedAt && (!model || !db.prepare('SELECT 1 FROM vectors WHERE memory_id = ? AND model = ?').get(m.id, model)));
    let indexed = 0;
    for (let i = 0; i < todo.length; i += EMBED_BATCH) {
      const batch = todo.slice(i, i + EMBED_BATCH);
      await yieldToQueries();
      const out = await embedder.embed(batch.map(m => m.text));
      if (out.model !== currentModel()) {
        const had = currentModel();
        setSetting('model', out.model);
        if (had) { setSetting('reindexedAt', now()); return index(); }   // a new model (for example after a macOS update) re-indexes everything
      }
      indexed += putVectors(out.model, batch.map((m, j) => ({ id: m.id, vector: out.vectors[j] })));
    }
    return { indexed };
  }
  function scheduleIndex(memories) {
    if (backend() !== 'apple-nl' || !embedder) return;
    indexing = (indexing ?? Promise.resolve()).then(() => index(memories)).catch((e) => { log(`[tai-memory] embedding skipped: ${e.message}`); return { indexed: 0 }; });
  }

  async function search({ text, limit = 8, kinds = null, vector = null, model = null } = {}) {
    const q = String(text ?? '').slice(0, 2000);
    const live = list({ limit: MAX_MEMORIES }).filter(m => !kinds || kinds.includes(m.kind));
    const cap = Math.max(1, Math.min(Number(limit) || 8, 50));
    let qv = Array.isArray(vector) && model ? { v: vector, model } : null;
    let slow = false;
    if (!qv && backend() === 'apple-nl' && embedder && q.trim()) {
      // v6.8.6.4 Gate 4 (TAI10): recall never waits behind indexing (a full re-index after a macOS update can take minutes).
      // The query is embedded now; memories not yet embedded are still found by keyword, below.
      const t0 = now(); prio.queries++;
      let timer;
      try {
        const out = await Promise.race([embedQuery(q), new Promise((resolve) => { timer = setTimeout(() => resolve(null), queryWaitMs); })]);
        if (out === null) { prio.keywordFallbacks++; slow = true; }
        else if (out.model === currentModel()) qv = { v: out.vectors[0], model: out.model };
      } catch (e) { log(`[tai-memory] query embedding unavailable: ${e.message}`); }
      finally { clearTimeout(timer); prio.queryWaitMs.push(now() - t0); if (prio.queryWaitMs.length > 200) prio.queryWaitMs.shift(); }
    }
    if (qv) {
      const vecs = vectorsFor(qv.model);
      if (vecs.size) {
        const embedded = live.filter(m => vecs.has(m.id)).map(m => ({ memory: m, score: cosine(qv.v, vecs.get(m.id)), basis: 'embedding' })).filter(h => h.score > 0.2);
        const pending = live.filter(m => !vecs.has(m.id));
        const extra = pending.length ? keywordHits(q, pending) : [];
        return { basis: 'embedding', model: qv.model, hits: [...embedded, ...extra].sort((a, b) => b.score - a.score).slice(0, cap), ...(pending.length ? { notYetIndexed: pending.length } : {}) };
      }
    }
    return { basis: 'keyword', model: null, hits: keywordHits(q, live).slice(0, cap), ...(slow ? { fallback: 'query-embedding-slow', waitedMs: queryWaitMs } : {}) };
  }
  function keywordHits(q, live) {
    const qw = new Set(words(q));
    return live.map(m => { const mw = words(m.text); const overlap = mw.filter(w => qw.has(w)).length; return { memory: m, score: qw.size ? overlap / Math.sqrt(qw.size * Math.max(1, mw.length)) : 0, basis: 'keyword' }; })
      .filter(h => h.score > 0).sort((a, b) => b.score - a.score);
  }

  function setBackend(b) {
    if (!MEMORY_BACKENDS.includes(b)) throw invalid(`backend must be one of ${MEMORY_BACKENDS.join(', ')}.`);
    const was = backend();
    setSetting('backend', b);
    if (b !== was) { setSetting('model', null); setSetting('reindexedAt', now()); }
    scheduleIndex(null);   // a backend change re-indexes; vectors of other models stay but are never ranked
    return status();
  }

  /** One-time, idempotent copy of the browser's memory files. The browser copy is never written. */
  function importFiles(files) {
    let imported = 0, skipped = 0;
    const summary = [];
    for (const f of Array.isArray(files) ? files.slice(0, 50) : []) {
      if (typeof f?.path !== 'string' || typeof f?.body !== 'string' || f.body.length > 500000) continue;
      const entries = memoryFileEntries(f.body);
      let n = 0;
      entries.forEach((text, i) => {
        const r = put({ text, kind: 'note', source: 'imported', sourceRefs: [`browser:${f.path}#${i + 1}`], importKey: sha(`${f.path}\n${text}`).slice(0, 40) }, { by: 'import' });
        if (r.duplicate) skipped++; else { imported++; n++; }
      });
      summary.push({ path: f.path, entries: entries.length, imported: n });
    }
    const prior = setting('import', null);
    const record = { at: prior?.at ?? now(), lastAt: now(), files: summary, imported: (prior?.imported ?? 0) + imported };
    setSetting('import', record);
    journal('import', { files: summary.map(s => ({ path: s.path, entries: s.entries, imported: s.imported })) });
    return { imported, skipped, record };
  }

  function status() {
    const counts = db.prepare("SELECT source, COUNT(*) AS n FROM memories WHERE deleted_at IS NULL GROUP BY source").all();
    const byModel = db.prepare('SELECT v.model, COUNT(*) AS n FROM vectors v JOIN memories m ON m.id = v.memory_id WHERE m.deleted_at IS NULL GROUP BY v.model').all();
    const live = counts.reduce((n, r) => n + r.n, 0), model = currentModel();
    return { manifest: { contract: 1, id: 'tai-memory-launcher', version: '1', location: 'launcher', authority: 'canonical', embedding: { backend: backend(), model } },
      memories: live, bySource: Object.fromEntries(counts.map(r => [r.source, r.n])), vectors: Object.fromEntries(byModel.map(r => [r.model, r.n])),
      pending: model ? Math.max(0, live - (byModel.find(r => r.model === model)?.n ?? 0)) : (backend() === 'keyword' ? 0 : live),
      import: setting('import', null), reindexedAt: setting('reindexedAt', null), path: store.path, journal: store.jsonlPath, embedderAvailable: !!embedder, priority: priorityStats() };
  }
  function exportAll() { return { schema: 'locai-tai-memory-export/1', exportedAt: new Date(now()).toISOString(), status: status(), memories: list({ limit: MAX_MEMORIES }), learned: learnedLog(1000) }; }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/memory/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/memory/'.length);
    try {
      if (isGet) {
        if (p === 'status') { json(200, status()); return true; }
        if (p === 'list') { json(200, { memories: list({ includeDeleted: url.searchParams.get('deleted') === '1', limit: Number(url.searchParams.get('limit')) || 500 }) }); return true; }
        if (p === 'learned') { json(200, { log: learnedLog(Number(url.searchParams.get('limit')) || 100) }); return true; }
        if (p === 'export') { json(200, exportAll()); return true; }
        json(404, { error: 'unknown memory route' }); return true;
      }
      const { body, error } = await readBoundedJson(req, 6 * 1024 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (p === 'put') { json(200, put(body?.memory, { by: body?.by === 'tai' ? 'tai' : body?.by === 'verifier' ? 'verifier' : 'owner', turnRef: typeof body?.turnRef === 'string' ? body.turnRef.slice(0, 120) : null })); return true; }
      if (p === 'update') { json(200, { memory: update(String(body?.id ?? ''), { text: body?.text, kind: body?.kind }) }); return true; }
      if (p === 'remove') { json(200, remove(String(body?.id ?? ''))); return true; }
      if (p === 'search') { json(200, await search({ text: body?.text, limit: body?.limit, kinds: Array.isArray(body?.kinds) ? body.kinds.filter(k => MEMORY_KINDS.includes(k)) : null, vector: body?.vector ?? null, model: typeof body?.model === 'string' ? body.model : null })); return true; }
      if (p === 'import') { json(200, importFiles(body?.files)); return true; }
      if (p === 'backend') { json(200, setBackend(body?.backend)); return true; }
      if (p === 'vectors') { json(200, { stored: putVectors(body?.model, body?.items) }); return true; }
      if (p === 'reindex') { json(200, await index()); return true; }
      json(404, { error: 'unknown memory route' }); return true;
    } catch (e) { json(e.code === 'invalid' ? 422 : 500, { error: String(e?.message ?? e), code: e.code ?? 'error' }); return true; }
  }

  return { handle, put, get, list, update, remove, search, setBackend, importFiles, status, exportAll, learnedLog, index, idle: () => indexing ?? Promise.resolve(), close: () => store.close(), path: store.path, jsonlPath: store.jsonlPath };
}

export const memoryDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'memory');
