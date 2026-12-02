// ── scripts/heal/intake.mjs (v6.6.3 §20/§21) — frozen source intake ─────────
// Two ways in: a registered repository root (copied, never edited) or a ZIP
// (validated entry by entry, fail-closed). Both produce the same layout.
import AdmZip from 'adm-zip';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { walkFiles, isExcludedRel } from './common.mjs';

export const ZIP_LIMITS = {
  maxCompressedBytes: 100 * 1024 * 1024,
  maxEntries: 20_000,
  maxEntryBytes: 50 * 1024 * 1024,
  maxTotalBytes: 500 * 1024 * 1024,
};

/**
 * Validate every entry BEFORE writing anything. Returns { ok, entries, stripPrefix }
 * or { ok: false, error }. Traversal, absolute paths, drive letters, symlinks and
 * devices, and any limit breach refuse the whole archive.
 */
export function inspectZip(buffer, limits = ZIP_LIMITS) {
  if (buffer.length > limits.maxCompressedBytes) return { ok: false, error: `The ZIP is ${(buffer.length / 1048576).toFixed(1)} MB; the limit is ${limits.maxCompressedBytes / 1048576} MB.` };
  let zip;
  try { zip = new AdmZip(buffer); } catch (e) { return { ok: false, error: `Not a readable ZIP (${e.message}).` }; }
  const entries = zip.getEntries();
  if (entries.length > limits.maxEntries) return { ok: false, error: `The ZIP has ${entries.length} entries; the limit is ${limits.maxEntries}.` };
  let total = 0;
  const files = [];
  for (const e of entries) {
    const raw = e.entryName.replace(/\\/g, '/');
    if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return { ok: false, error: `Refused: "${raw}" is an absolute path.` };
    if (raw.split('/').some(seg => seg === '..')) return { ok: false, error: `Refused: "${raw}" escapes the archive (../).` };
    const norm = posix.normalize(raw);
    if (norm.startsWith('..')) return { ok: false, error: `Refused: "${raw}" escapes the archive.` };
    // Unix mode lives in the high 16 bits of the external attributes.
    const mode = (e.header.attr >>> 16) & 0o170000;
    if (mode === 0o120000) return { ok: false, error: `Refused: "${raw}" is a symbolic link.` };
    if (mode && mode !== 0o100000 && mode !== 0o040000) return { ok: false, error: `Refused: "${raw}" is a device or special file.` };
    if (e.isDirectory) continue;
    const size = e.header.size;
    if (size > limits.maxEntryBytes) return { ok: false, error: `Refused: "${raw}" is ${(size / 1048576).toFixed(1)} MB; the per-file limit is ${limits.maxEntryBytes / 1048576} MB.` };
    total += size;
    if (total > limits.maxTotalBytes) return { ok: false, error: `Refused: the ZIP expands beyond ${limits.maxTotalBytes / 1048576} MB.` };
    files.push({ entry: e, rel: norm.replace(/^\.\//, '') });
  }
  if (!files.length) return { ok: false, error: 'The ZIP contains no files.' };
  // A single top-level folder (e.g. repo-main/) is stripped so the repo root is the copy root.
  const tops = new Set(files.map(f => f.rel.split('/')[0]));
  const stripPrefix = tops.size === 1 && files.every(f => f.rel.includes('/')) ? `${[...tops][0]}/` : '';
  return { ok: true, files, stripPrefix, total, count: files.length };
}

/** Extract a validated ZIP into `dest` (created fresh). Excluded paths are skipped. */
export function extractZip(buffer, dest, limits = ZIP_LIMITS) {
  const inspected = inspectZip(buffer, limits);
  if (!inspected.ok) return inspected;
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  let written = 0, skipped = 0;
  for (const f of inspected.files) {
    const rel = inspected.stripPrefix ? f.rel.slice(inspected.stripPrefix.length) : f.rel;
    if (!rel || isExcludedRel(rel)) { skipped++; continue; }
    const abs = join(dest, ...rel.split('/'));
    if (!abs.startsWith(dest)) return { ok: false, error: `Refused: "${rel}" resolves outside the workspace.` };
    mkdirSync(dirname(abs), { recursive: true });
    // v6.8.8.4 A6 (item 10, adm-zip 0.6.1): getData now throws on an entry whose data runs past its declared size or past
    // the archive (MAX_OUTPUT_EXCEEDED, INVALID_LOC). A handed-in archive LocAI did not make is refused, not half-read.
    let data;
    try { data = f.entry.getData(); } catch { rmSync(dest, { recursive: true, force: true }); return { ok: false, error: `Refused: "${rel}" could not be read from the archive safely.` }; }
    writeFileSync(abs, data);
    written++;
  }
  return { ok: true, written, skipped, stripped: inspected.stripPrefix || null };
}

/**
 * Copy a registered root into `dest`. `readable(rel)` is the repo bridge's own
 * allowlist, so a copy can never see more than repo_read could.
 */
export function copyRoot(srcRoot, dest, { readable = () => true } = {}) {
  if (!existsSync(srcRoot)) return { ok: false, error: 'The repository root does not exist.' };
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  let written = 0;
  for (const f of walkFiles(srcRoot, { filter: readable })) {
    const target = join(dest, ...f.rel.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(f.abs, target);
    written++;
  }
  return { ok: true, written };
}
