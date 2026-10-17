// ── scripts/tai-store/sqlite.mjs (v6.8.5 M4/M7) — the launcher's local SQLite stores (node:sqlite) ──
// node:sqlite is still marked experimental in Node 24, so its behaviour is pinned by focused tests and every store
// keeps an append-only JSONL export as a fallback. One file per store, WAL journal, schema versioned by
// PRAGMA user_version. Everything stays on this Mac under .locai/tai/.
import { mkdirSync, chmodSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** Loaded lazily so a Node without node:sqlite fails with a clear message instead of at import time. */
function sqlite() {
  try { return require('node:sqlite'); }
  catch (e) { throw Object.assign(new Error(`This Node (${process.version}) has no node:sqlite. LocAI needs Node 22.13+ (the owner's Mac has 24.14).`), { code: 'sqlite-unavailable', cause: e }); }
}

/**
 * Open (or create) a store. `migrations[i]` upgrades user_version i → i+1. Returns { db, path, jsonl(line), close }.
 */
export function openStore(dir, name, migrations) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* best effort */ }
  const path = join(dir, `${name}.sqlite`);
  const { DatabaseSync } = sqlite();
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');
  const version = Number(db.prepare('PRAGMA user_version').get().user_version ?? 0);
  for (let v = version; v < migrations.length; v++) {
    db.exec('BEGIN');
    try { migrations[v](db); db.exec(`PRAGMA user_version = ${v + 1}`); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const jsonlPath = join(dir, `${name}.export.jsonl`);
  return {
    db, path, jsonlPath,
    /** Append-only JSONL mirror (the fallback if node:sqlite changes behaviour). */
    jsonl(record) { appendFileSync(jsonlPath, JSON.stringify(record) + '\n', { mode: 0o600 }); },
    hasJsonl: () => existsSync(jsonlPath),
    close() { try { db.close(); } catch { /* closed */ } },
  };
}

/** Run fn inside one transaction. */
export function tx(db, fn) {
  db.exec('BEGIN');
  try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
