// ── scripts/check-no-artifacts.mjs — repository hygiene (house rules 8 and 11) ──
//
//   node scripts/check-no-artifacts.mjs     (npm run check:artifacts; also run first by the quick lane)
//
// A size-and-type check on the files git tracks. It reads no document's wording. It fails when:
//   1. EVIDENCE   an evidence-style file (image, video, audio, archive, log, HAR, trace, packet capture, NDJSON/JSONL
//                 stream, PDF or office file) is tracked anywhere except an app asset folder (public/, src/assets/) or a
//                 small test-input fixture folder (a folder named fixture* or fixtures under scripts/ or tests/, each
//                 file at most FIXTURE_MAX_BYTES);
//   2. RECEIPT    a JSON file sits in a run-output folder (receipts/, evidence/, smoke/, screens/, screenshots/,
//                 traces/, runs/) outside a fixture folder;
//   3. DOC TYPE   a file under docs/ is not a text document (.md or .txt; .html only inside a build folder or
//                 docs/reference/);
//   4. DOC SIZE   a single file under docs/ is larger than DOC_FILE_MAX_BYTES;
//   5. LOOSE PLAN a file sits directly in docs/build-contract/ instead of its version folder (house rule 11);
//   6. FOLDER     a docs/build-contract/<version>/ folder is larger than BUILD_FOLDER_MAX_BYTES in total.
//
// v6.8.6.4 Gate 3 added rule 1 for docs/ and tests/; v6.8.7.3 (D10) moved the old evidence to the archive branch
// archive/evidence-pre-v6873 and widened the guard to the whole tree. CI output belongs in GitHub Actions artifacts
// (14-day retention), owner-Mac output stays on the Mac, and UI screenshots go in the pull request description.
// scripts/artifact-guard-allowlist.json names the few files that predate the guard and the one folder with a larger
// limit. It only shrinks: nothing new may be added to it.
import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARTIFACT = /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|avif|ico|icns|mov|mp4|m4v|webm|mkv|avi|wav|mp3|m4a|aiff?|caf|flac|ogg|zip|tgz|tar|tar\.gz|gz|bz2|xz|7z|dmg|pkg|log|har|trace|pcap|ndjson|jsonl|pdf|rtf|docx?|xlsx?|pptx?)$/i;
export const ASSET_DIRS = /^(public|src\/assets)\//;
export const FIXTURE_PATH = /^(scripts|tests)\/(.+\/)?(fixture[^/]*|fixtures)\//;
export const RUN_OUTPUT_JSON = /(^|\/)(receipts?|evidence|smoke|screens|screenshots|traces?|runs)\/(.+\/)?[^/]+\.json$/i;
export const DOC_TEXT = /\.(md|txt)$/i;
export const DOC_HTML_OK = /^docs\/(build-contract\/[^/]+|reference)\/.+\.html?$/i;
export const BUILD_FOLDER = /^docs\/build-contract\/([^/]+)\//;
export const FIXTURE_MAX_BYTES = 256 * 1024;
export const DOC_FILE_MAX_BYTES = 512 * 1024;
/* 400 KB holds a build's plan, gate reports and owner notes many times over (the largest text-only folder at
   v6.8.7.3 was v6.8.6.3 at 311 KB). From the v6.8.8 close no folder has a larger limit: older build folders and a closed
   build's superseded reports move to an archive branch at each close (house rule 16), and folderLimits only shrinks. */
export const BUILD_FOLDER_MAX_BYTES = 400 * 1024;

const kb = n => `${Math.round(n / 1024)} KB`;

/** Every rule above over a list of tracked paths. Returns [{ path, rule, detail }]. */
export function hygieneProblems(files, { allow = new Set(), folderLimits = {}, sizeOf = () => 0 } = {}) {
  const problems = [];
  const add = (path, rule, detail) => problems.push({ path, rule, detail });
  const folders = new Map();
  for (const f of files) {
    const size = sizeOf(f);
    const bf = BUILD_FOLDER.exec(f);
    if (bf) folders.set(bf[0].slice(0, -1), (folders.get(bf[0].slice(0, -1)) ?? 0) + size);
    if (allow.has(f)) continue;
    const fixture = FIXTURE_PATH.test(f);
    if (ARTIFACT.test(f)) {
      if (fixture) { if (size > FIXTURE_MAX_BYTES) add(f, 'EVIDENCE', `fixture is ${kb(size)}; test inputs are at most ${kb(FIXTURE_MAX_BYTES)}`); }
      else if (!ASSET_DIRS.test(f)) add(f, 'EVIDENCE', 'evidence-style file outside public/, src/assets/ or a small fixture folder');
      continue;
    }
    if (!fixture && RUN_OUTPUT_JSON.test(f)) { add(f, 'RECEIPT', 'JSON in a run-output folder'); continue; }
    if (f.startsWith('docs/')) {
      if (!DOC_TEXT.test(f) && !DOC_HTML_OK.test(f)) add(f, 'DOC_TYPE', 'docs/ holds text documents only (.md, .txt)');
      else if (size > DOC_FILE_MAX_BYTES) add(f, 'DOC_SIZE', `${kb(size)}; a document is at most ${kb(DOC_FILE_MAX_BYTES)}`);
      if (/^docs\/build-contract\/[^/]+$/.test(f)) add(f, 'LOOSE_PLAN', 'put it in docs/build-contract/<version>/');
    }
  }
  for (const [folder, total] of folders) {
    const limit = folderLimits[folder] ?? BUILD_FOLDER_MAX_BYTES;
    if (total > limit) add(folder + '/', 'FOLDER', `${kb(total)} in total; a build folder is at most ${kb(limit)}`);
  }
  return problems;
}

/** Kept for the v6.8.6.4 callers: the paths of every problem. */
export function artifactProblems(files, opts = {}) {
  return hygieneProblems(files, opts).map(p => p.path);
}

export function loadAllowlist(root = ROOT) {
  return new Set(loadAllowlistFile(root).files);
}

export function loadAllowlistFile(root = ROOT) {
  const j = JSON.parse(readFileSync(join(root, 'scripts/artifact-guard-allowlist.json'), 'utf8'));
  return { files: j.files ?? [], folderLimits: j.folderLimits ?? {} };
}

export function trackedFiles(root = ROOT) {
  const r = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return null;
  return r.stdout.split('\0').filter(Boolean);
}

/** The check over the repository as it stands (the files git tracks, the allowlist, each file's size on disk), or null
 *  when git could not list the files. v6.8.8.8 s7B (C1): `scripts/preflight.mjs --runs-ci` runs it too, so a push meant
 *  to run CI is refused here first (run 48997211178 went red on DOC_SIZE alone). */
export function repositoryProblems(root = ROOT) {
  const files = trackedFiles(root);
  if (!files) return null;
  const { files: allowed, folderLimits } = loadAllowlistFile(root);
  const allow = new Set(allowed);
  const sizeOf = f => { try { return statSync(join(root, f)).size; } catch { return 0; } };
  return { files, allowed, allow, problems: hygieneProblems(files, { allow, folderLimits, sizeOf }) };
}
/** The refusal line for a push meant to run CI, or null when the check passes. */
export function runsCiHygieneProblem(root = ROOT) {
  const r = repositoryProblems(root);
  if (!r) return 'PREFLIGHT_HYGIENE: git ls-files failed, so scripts/check-no-artifacts.mjs could not run.';
  return r.problems.length ? `PREFLIGHT_HYGIENE: scripts/check-no-artifacts.mjs found ${r.problems.length} problem(s); the CI Mac would fail on them:\n  ${r.problems.map(p => `${p.rule.padEnd(10)} ${p.path}  (${p.detail})`).join('\n  ')}` : null;
}

function main() {
  const r = repositoryProblems();
  if (!r) { console.error('check-no-artifacts: git ls-files failed'); return 2; }
  const { files, allowed, allow, problems } = r;
  const tracked = new Set(files);
  const stale = allowed.filter(f => !tracked.has(f));
  if (stale.length) console.log(`check-no-artifacts: ${stale.length} allowlisted file(s) no longer tracked; remove them from the allowlist.`);
  if (problems.length) {
    console.error(`check-no-artifacts: ${problems.length} repository hygiene problem(s) (house rules 8 and 11):\n  ${problems.map(p => `${p.rule.padEnd(10)} ${p.path}  (${p.detail})`).join('\n  ')}\nPut CI output in GitHub Actions artifacts, owner-Mac output on the Mac, UI screenshots in the PR description, and a build's documents in docs/build-contract/<version>/.`);
    return 1;
  }
  console.log(`check-no-artifacts: OK (${files.length} tracked files; ${allow.size} grandfathered; build folders at most ${kb(BUILD_FOLDER_MAX_BYTES)}).`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main());
