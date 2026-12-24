// ── scripts/tai-home/homeStorage.mjs (v6.8.8.13 session 3, Gate A2) — a small `localStorage` for TIA Home, in one file ──
//
// His choices, her conversations, findings and minutes are on the Mac already (scripts/tai-store/). What is left is each process's own
// bookkeeping, which her code keeps in `localStorage`: which action was attempted and whether its outcome was written, chief among them.
// It must outlive a crash, or an action could look as if it had never been tried. In TIA Home that is this file: whole or not at all,
// readable by Ty only. No secret is kept here: provider keys never reach TIA Home.
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const HOME_STORAGE_MAX_BYTES = 8 * 1024 * 1024;
export function createHomeStorage(path) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const items = new Map();
  try { const v = JSON.parse(readFileSync(path, 'utf8')); if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) if (typeof x === 'string') items.set(k, x); }
  catch (e) { if (e?.code !== 'ENOENT') { try { renameSync(path, `${path}.damaged`); } catch { /* it cannot be moved either */ } } }
  const save = () => {
    const text = JSON.stringify(Object.fromEntries(items));
    if (text.length > HOME_STORAGE_MAX_BYTES) throw new Error('TIA Home’s own storage is full.');
    writeFileSync(`${path}.tmp`, text, { mode: 0o600 }); renameSync(`${path}.tmp`, path);
  };
  try { chmodSync(path, 0o600); } catch { /* not there yet */ }
  const change = (f) => { const was = new Map(items); f(); try { save(); } catch (e) { items.clear(); for (const [k, v] of was) items.set(k, v); throw e; } };   // refused whole, as a browser's is
  return {
    getItem: (k) => items.get(String(k)) ?? null,
    setItem: (k, v) => { if (items.get(String(k)) === String(v)) return; change(() => items.set(String(k), String(v))); },
    removeItem: (k) => { if (items.has(String(k))) change(() => items.delete(String(k))); },
    clear: () => change(() => items.clear()),
    key: (i) => [...items.keys()][i] ?? null,
    get length() { return items.size; },
  };
}
