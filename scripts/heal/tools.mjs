// ── scripts/heal/tools.mjs (v6.6.3 §24) — model tools over the CONTAINED copy ──
// Realpath containment (reusing job-workspace.mjs's authority), excluded and
// credential paths invisible, text-only reads/writes, fingerprint-checked edits.
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { containedPath } from '../job-workspace.mjs';
import { isExcludedRel, isTextPath, sha256, walkFiles, MAX_TEXT_BYTES } from './common.mjs';

function resolveRel(repoDir, rel, allowMissing = false) {
  const clean = String(rel ?? '').replace(/\\/g, '/').replace(/^\.?\/+/, '');
  if (!clean) return { ok: false, error: 'A path is required.' };
  if (isExcludedRel(clean)) return { ok: false, error: `${clean} is not available to models (dependencies, VCS, build output, caches and credential files are excluded).` };
  const c = containedPath(repoDir, clean, { allowMissing });
  if (!c.ok) return c;
  if (existsSync(c.abs) && lstatSync(c.abs).isSymbolicLink()) return { ok: false, error: `${clean} is a symbolic link and cannot be used.` };
  return c;
}

export function wsList(repoDir, dir = '') {
  const files = walkFiles(repoDir).filter(f => !dir || f.rel === dir || f.rel.startsWith(`${dir.replace(/\/+$/, '')}/`));
  return { ok: true, files: files.map(f => ({ path: f.rel, bytes: f.size })).slice(0, 4000), truncated: files.length > 4000 };
}

export function wsRead(repoDir, rel, { from = 1, to = 0 } = {}) {
  const c = resolveRel(repoDir, rel);
  if (!c.ok) return c;
  if (!existsSync(c.abs) || statSync(c.abs).isDirectory()) return { ok: false, error: `${c.rel} not found.` };
  if (!isTextPath(c.rel)) return { ok: false, error: `${c.rel} is not a text file.` };
  const buf = readFileSync(c.abs);
  if (buf.length > MAX_TEXT_BYTES) return { ok: false, error: `${c.rel} is too large to read (${buf.length} bytes).` };
  const lines = buf.toString('utf8').split('\n');
  const start = Math.max(1, Number(from) || 1);
  const end = Number(to) > 0 ? Math.min(lines.length, Number(to)) : Math.min(lines.length, start + 399);
  return { ok: true, path: c.rel, fingerprint: sha256(buf), lines: lines.length, from: start, to: end, text: lines.slice(start - 1, end).map((l, i) => `${String(start + i).padStart(5)}\t${l}`).join('\n') };
}

/** Full write. `expectFingerprint` (optional) refuses a write over bytes the model has not seen. */
export function wsWrite(repoDir, rel, content, { expectFingerprint } = {}) {
  const c = resolveRel(repoDir, rel, true);
  if (!c.ok) return c;
  if (!isTextPath(c.rel)) return { ok: false, error: `${c.rel} is not a text file type models may write.` };
  if (typeof content !== 'string') return { ok: false, error: 'content must be a string.' };
  const existed = existsSync(c.abs);
  const before = existed ? sha256(readFileSync(c.abs)) : null;
  if (expectFingerprint && before !== expectFingerprint) return { ok: false, stale: true, error: `${c.rel} changed since it was read (fingerprint mismatch). Read it again first.` };
  mkdirSync(dirname(c.abs), { recursive: true });
  writeFileSync(c.abs, content, 'utf8');
  return { ok: true, path: c.rel, created: !existed, beforeFingerprint: before, fingerprint: sha256(Buffer.from(content)), bytes: Buffer.byteLength(content) };
}

/** Exact-string edit against CURRENT bytes (re-read here, never from an index chunk). */
export function wsEdit(repoDir, rel, oldText, newText, { replaceAll = false } = {}) {
  const c = resolveRel(repoDir, rel);
  if (!c.ok) return c;
  if (!existsSync(c.abs)) return { ok: false, error: `${c.rel} not found.` };
  const text = readFileSync(c.abs, 'utf8');
  const needle = String(oldText ?? '');
  if (!needle) return { ok: false, error: 'old_text is required.' };
  const count = text.split(needle).length - 1;
  if (!count) return { ok: false, error: `old_text was not found in ${c.rel}. Read the file again; it may have changed.` };
  if (count > 1 && !replaceAll) return { ok: false, error: `old_text occurs ${count} times in ${c.rel}; include more context or set replace_all.` };
  const next = replaceAll ? text.split(needle).join(String(newText ?? '')) : text.replace(needle, () => String(newText ?? ''));
  return wsWrite(repoDir, c.rel, next);
}

export function wsDelete(repoDir, rel) {
  const c = resolveRel(repoDir, rel);
  if (!c.ok) return c;
  if (!existsSync(c.abs) || statSync(c.abs).isDirectory()) return { ok: false, error: `${c.rel} is not a file.` };
  const before = sha256(readFileSync(c.abs));
  rmSync(c.abs, { force: true });
  return { ok: true, path: c.rel, deleted: true, beforeFingerprint: before };
}

export function wsMove(repoDir, from, to) {
  const a = resolveRel(repoDir, from);
  if (!a.ok) return a;
  const b = resolveRel(repoDir, to, true);
  if (!b.ok) return b;
  if (!existsSync(a.abs) || statSync(a.abs).isDirectory()) return { ok: false, error: `${a.rel} is not a file.` };
  if (existsSync(b.abs)) return { ok: false, error: `${b.rel} already exists.` };
  mkdirSync(dirname(b.abs), { recursive: true });
  renameSync(a.abs, b.abs);
  return { ok: true, from: a.rel, to: b.rel };
}
