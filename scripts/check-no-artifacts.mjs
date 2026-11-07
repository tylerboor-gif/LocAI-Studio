// ── scripts/check-no-artifacts.mjs (v6.8.6.4 Gate 3) — house rule 8: evidence images and run artifacts stay out of git ──
//
//   node scripts/check-no-artifacts.mjs        exit 1 if a tracked file under docs/ or tests/ is an image, video, archive,
//                                              log, HAR or trace that is not grandfathered in scripts/artifact-guard-allowlist.json
//
// CI output belongs in GitHub Actions artifacts (14-day retention); owner-Mac output stays on the Mac; screenshots for
// UI work go in the pull request description. The only exception is a small test INPUT under tests/support/fixtures/.
// The allowlist only shrinks: entries are files that were already committed when the guard landed (v6.8.6.4 Gate 3).
import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARTIFACT = /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|avif|mov|mp4|m4v|webm|mkv|avi|wav|mp3|m4a|zip|tgz|tar|tar\.gz|gz|7z|log|har|trace|pcap)$/i;
export const GUARDED = /^(docs|tests)\//;
export const FIXTURE_DIR = 'tests/support/fixtures/';
export const FIXTURE_MAX_BYTES = 256 * 1024;

export function artifactProblems(files, { allow = new Set(), sizeOf = () => 0 } = {}) {
  const problems = [];
  for (const f of files) {
    if (!GUARDED.test(f) || !ARTIFACT.test(f) || allow.has(f)) continue;
    if (f.startsWith(FIXTURE_DIR) && sizeOf(f) <= FIXTURE_MAX_BYTES) continue;
    problems.push(f);
  }
  return problems;
}

export function loadAllowlist(root = ROOT) {
  return new Set(JSON.parse(readFileSync(join(root, 'scripts/artifact-guard-allowlist.json'), 'utf8')).files);
}

function main() {
  const r = spawnSync('git', ['ls-files', '-z', 'docs', 'tests'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) { console.error('check-no-artifacts: git ls-files failed'); return 2; }
  const files = r.stdout.split('\0').filter(Boolean);
  const allow = loadAllowlist();
  const problems = artifactProblems(files, { allow, sizeOf: f => statSync(join(ROOT, f)).size });
  const stale = [...allow].filter(f => !files.includes(f));
  if (stale.length) console.log(`check-no-artifacts: ${stale.length} allowlisted file(s) no longer tracked; remove them from the allowlist.`);
  if (problems.length) {
    console.error(`check-no-artifacts: ${problems.length} evidence/run artifact(s) committed under docs/ or tests/ (house rule 8):\n  ${problems.join('\n  ')}\nPut CI output in GitHub Actions artifacts, owner-Mac output on the Mac, and UI screenshots in the PR description.`);
    return 1;
  }
  console.log(`check-no-artifacts: OK (${files.length} tracked files under docs/ and tests/; ${allow.size} grandfathered).`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main());
