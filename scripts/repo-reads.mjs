// ── scripts/repo-reads.mjs (v6.8.8.13 session 5, Gate A) — what the launcher reads of a repository, and for whom ──
//
// The three read-only routes a brain is answered from: `/repo/index-search`, `/repo/index-summary` and `/repo/read`. They were inside
// dev-local.mjs, which cannot be loaded without starting the launcher, so nothing could hold them to their own rules; they are here, and the
// launcher, the tests and any stand-in run the same ones (house rule 22). Nothing here writes to the repository or runs anything.
//
// LocAI's own folder is read by an allowlist (SELF_READ_DIRS, SELF_ROOT_FILES). Two holes are closed here, both older than this session:
//   · a secret inside an allowed folder (`scripts/.env`, `src/x.env`, a key file) was served: `readable` looked only at the first folder;
//   · a link was followed wherever it led: the check was made on the path as written. It is made on the file itself now.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { isExcludedRel } from './heal/common.mjs';
import { indexSummary, searchIndex } from './heal/repoIndex.mjs';

export const SELF_READ_DIRS = Object.freeze(['src', 'server', 'docs', 'scripts']);
export const SELF_ROOT_FILES = Object.freeze(['package.json', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'vite.config.ts', 'index.html', 'README.md', 'eslint.config.js']);
export const SKIP_DIR = new Set(['node_modules', 'dist', '.git', '.hub-backups']);
/** The text files this app reads. An environment file is never one of them. */
export const READ_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|css|scss|html|json|md|txt|yml|yaml|toml|sh|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sql|vue|svelte|lock)$/i;

/** A path as the repository names it, or null when it climbs out. By its letters alone; `insideFor` looks at the file. */
export function repoRel(root, p) {
  const rel = relative(root.path, resolve(root.path, String(p || '').replace(/^\/+/, ''))).split(sep).join('/');
  return !rel || rel === '..' || rel.startsWith('../') ? null : rel;
}
/** May this path be read? In LocAI's own folder: the allowlist, and never a secret, a hidden file or a build folder inside it. A root he
 *  chose himself: all of it but its noise, its hidden files and its secrets. */
export function readable(root, rel) {
  if (isExcludedRel(rel) || /\.env$/i.test(rel)) return false;
  if (rel.split('/').some((x) => SKIP_DIR.has(x) || x.startsWith('.'))) return false;
  return root.self ? SELF_READ_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`)) || SELF_ROOT_FILES.includes(rel) : true;
}
/** The file a path leads to, when that is in the repository and may be read too (a link is judged by where it goes); else null. */
export function insideFor(root, rel) {
  try { const real = relative(realpathSync(root.path), realpathSync(join(root.path, rel))).split(sep).join('/'); return real && real !== '..' && !real.startsWith('../') && readable(root, real) ? join(root.path, rel) : null; } catch { return null; }
}

const DECLARES = [
  [/\.(ts|tsx|js|jsx|mjs|cjs)$/i, /^(export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(function\*?|class|interface|type|enum|const|let)\s+([A-Za-z_$][\w$]*)/],
  [/\.swift$/i, /^(public\s+|open\s+)?(?:private\s+|fileprivate\s+|internal\s+|final\s+|@\w+\s+)*(func|class|struct|enum|protocol|actor|extension|let|var)\s+([A-Za-z_]\w*)/],
  [/\.py$/i, /^()(?:async\s+)?(def|class)\s+([A-Za-z_]\w*)/],
  [/\.mdx?$/i, /^()(#{1,4})\s+(.{1,120})/],
];
/** A file's top-level names, each with its line: what is declared at the start of a line (a heading, in a document). Pure. */
export function outlineOf(rel, text) {
  const re = DECLARES.find(([ext]) => ext.test(rel))?.[1], lines = text.split('\n');
  const names = [];
  if (re) lines.forEach((l, i) => { const m = re.exec(l); if (m) names.push({ line: i + 1, kind: m[2].startsWith('#') ? 'heading' : m[2].replace('*', ''), name: m[3].trim(), ...(m[1] ? { exported: true } : {}) }); });
  return { path: rel, lines: lines.length, names, known: !!re };
}

/** One of the three routes, answered: `{ code, body }`, or null for a route that is not one of them. `get(name)`: a query field;
 *  `indexNow()`: the prepared index of this root, brought up to date (dev-local.mjs `preparedIndex`). */
export function repoReadRoute(sub, get, root, indexNow) {
  const ok = (body) => ({ code: 200, body }), no = (code, error) => ({ code, body: { error } });
  if (sub === 'index-search') {
    const q = get('q') || '';
    if (!q) return no(400, 'q required');
    const { index, stats } = indexNow(), { hits, total } = searchIndex(index, q, { limit: Math.min(20, Number(get('limit')) || 8) });
    return ok({ hits, total: total ?? hits.length, stats, root: root.id });
  }
  if (sub !== 'index-summary' && sub !== 'read') return null;
  const asked = get('path') || '';
  if (sub === 'index-summary' && !asked) {
    const { index, stats } = indexNow();
    let pkg = null; try { pkg = JSON.parse(readFileSync(join(root.path, 'package.json'), 'utf8')); } catch { /* none */ }
    return ok({ ...indexSummary(index, pkg), stats, root: root.id, label: root.label });
  }
  const rel = repoRel(root, asked);
  if (rel === null || !readable(root, rel)) return no(403, 'outside the allowlist');
  if (!READ_EXT.test(rel)) return no(415, `${rel} is not a text file this app reads`);
  const abs = join(root.path, rel);
  if (!existsSync(abs)) return no(404, `${rel} not found`);
  if (!insideFor(root, rel)) return no(403, 'outside the allowlist');
  if (statSync(abs).isDirectory()) return no(404, `${rel} not found`);
  const text = readFileSync(abs, 'utf8');
  if (sub === 'index-summary') return ok({ file: outlineOf(rel, text), root: root.id });   // one file's names, read now
  if (get('raw') === '1') return ok({ text });
  const from = Math.max(1, Number(get('from')) || 1), to = Number(get('to')) || 0, lines = text.split('\n');
  const slice = lines.slice(from - 1, to > 0 ? to : Math.min(lines.length, from - 1 + 400)), shownTo = from - 1 + slice.length;
  return ok({ text: slice.map((l, i) => `${String(from + i).padStart(5)}\t${l}`).join('\n') + (shownTo < lines.length ? `\n… lines ${from}–${shownTo} of ${lines.length}. Continue with repo_read({ path: "${rel}", from: ${shownTo + 1} }).` : ''), lines: lines.length });
}
