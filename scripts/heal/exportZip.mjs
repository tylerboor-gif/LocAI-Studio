// ── scripts/heal/exportZip.mjs (v6.6.3 §32) — candidate ZIP of the fixed copy ──
import AdmZip from 'adm-zip';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { EXCLUDED_DIRS, walkFiles } from './common.mjs';

export const safeZipName = (name) => String(name).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'candidate.zip';

export function candidateName({ version, repoName }) {
  if (version) return safeZipName(`LocAI-studio_v${String(version).replace(/^v/, '').replace(/\./g, '_')}_candidate.zip`);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return safeZipName(`${repoName || 'repo'}-candidate-${stamp}.zip`);
}

/**
 * Zip the working copy under a top folder. `.git`, `node_modules`, `.locai`,
 * caches and credential files are never included; `dist` IS included when the
 * approved build produced it (`includeDist`).
 */
export function exportCandidate(repoDir, outDir, { name, topFolder, includeDist = true } = {}) {
  const zip = new AdmZip();
  const files = [];
  const walkFilter = (rel) => rel.length > 0;
  for (const f of walkFiles(repoDir, { filter: walkFilter })) files.push(f);
  if (includeDist && existsSync(join(repoDir, 'dist'))) {
    // `dist` is excluded from walks by default (it is never model-visible); add it back for packaging.
    const saved = EXCLUDED_DIRS.has('dist');
    EXCLUDED_DIRS.delete('dist');
    try { for (const f of walkFiles(join(repoDir, 'dist'))) files.push({ ...f, rel: `dist/${f.rel}` }); }
    finally { if (saved) EXCLUDED_DIRS.add('dist'); }
  }
  const top = topFolder ? `${safeZipName(topFolder)}/` : '';
  for (const f of files) zip.addLocalFile(f.abs, `${top}${f.rel.split('/').slice(0, -1).join('/')}`, f.rel.split('/').pop());
  mkdirSync(outDir, { recursive: true });
  const fileName = safeZipName(name || 'candidate.zip');
  const out = join(outDir, fileName);
  zip.writeZip(out);
  return { ok: true, name: fileName, path: out, entries: files.length, includesDist: files.some(f => f.rel.startsWith('dist/')) };
}
