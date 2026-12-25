// ── scripts/heal/common.mjs (v6.6.3) — shared rules for the contained self-heal core ──
// Node-side, because only here can FS containment actually be enforced.
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

/** Never copied into a job workspace, never indexed, never exported, never model-visible. */
export const EXCLUDED_DIRS = new Set(['.git', 'node_modules', 'dist', '.locai', '.hub-backups', '.cache', '.next', '.turbo', '.parcel-cache', 'coverage', '.vite', '.svelte-kit', '__pycache__', '.venv', 'venv']);
/** Operational files that never ship and never enter a workspace. */
export const EXCLUDED_FILES = new Set(['.hub-roots.json', '.DS_Store', 'Thumbs.db']);
/** Credential stores: never copied, never indexed, never readable by models. */
export const SECRET_FILE = /(^|\/)(\.env(\..*)?|\.npmrc|\.netrc|\.pypirc|id_[a-z0-9]+(\.pub)?|.*\.(pem|key|p12|pfx|keystore|jks)|credentials(\.json)?|service-account[^/]*\.json|secrets?\.(json|ya?ml|toml))$/i;
export const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|css|scss|sass|less|html?|json|md|mdx|txt|yml|yaml|toml|sh|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sql|vue|svelte|xml|svg|graphql|gql|ini|cfg|conf|lock|gitignore|editorconfig|prettierrc|eslintrc|babelrc|nvmrc)$/i;
export const MAX_TEXT_BYTES = 2_000_000;

export const toPosix = (p) => p.split(sep).join('/');
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export function isExcludedRel(rel) {
  const parts = rel.split('/');
  if (parts.some(p => EXCLUDED_DIRS.has(p))) return true;
  if (EXCLUDED_FILES.has(parts[parts.length - 1])) return true;
  return SECRET_FILE.test(rel);
}
export const isTextPath = (rel) => TEXT_EXT.test(rel) || /(^|\/)(Makefile|Dockerfile|LICENSE|README)$/i.test(rel);

/**
 * Walk a tree WITHOUT following symlinks, skipping excluded dirs/files.
 * Returns [{ rel, abs, size, mtimeMs }].
 */
export function walkFiles(root, { limit = 50_000, filter } = {}) {
  const out = [];
  const visit = (dir, prefix) => {
    let names;
    try { names = readdirSync(dir); } catch { return; }
    for (const name of names.sort()) {
      if (out.length >= limit) return;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (isExcludedRel(rel)) continue;
      const abs = join(dir, name);
      let st;
      try { st = lstatSync(abs); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) { visit(abs, rel); continue; }
      if (!st.isFile()) continue;
      if (filter && !filter(rel)) continue;
      out.push({ rel, abs, size: st.size, mtimeMs: st.mtimeMs });
    }
  };
  visit(root, '');
  return out;
}

export function readText(abs) {
  const buf = readFileSync(abs);
  if (buf.includes(0)) return null; // binary
  return buf.toString('utf8');
}
