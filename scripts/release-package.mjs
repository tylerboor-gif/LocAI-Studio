/**
 * scripts/release-package.mjs (v6.6.6.1 recovery §6) — PACKAGE THE QUALIFIED TREE.
 *
 * ⚠️ THE DEFECT THIS EXISTS TO PREVENT.
 * The previous delivery was hand-zipped from the working directory. It shipped
 * `.git`, and — worse — the tree was edited AFTER the promoted qualification
 * run, so the ZIP recomputed to a different candidate fingerprint than the one
 * the manifest recorded. The owner received a package that Test Bench had never
 * qualified, with a manifest claiming it had. A file count that happens to
 * match is not identity.
 *
 * So packaging is no longer a `zip` command. It is:
 *
 *   1. build the archive from the SAME normalized file set Test Bench uses to
 *      identify a candidate tree (`buildManifest`), which already excludes VCS,
 *      dependencies, build output, caches and workspaces;
 *   2. recompute the candidate fingerprint FROM THE ARCHIVE'S OWN ENTRIES;
 *   3. compare it to the promoted manifest;
 *   4. refuse to deliver on any difference.
 *
 * Step 4 is a hard release gate. A mismatch is not a warning.
 */
import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, canonicalPathCompare, manifestFingerprintEntries, isCandidateSource, isQualificationOutputPath } from './heal/manifest.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* The one exclusion rule, shared with Test Bench identity. Anything that is not
   candidate source must be out of BOTH the fingerprint and the archive, or the
   two can never agree. */
export function isQualificationOutput(rel) { return isQualificationOutputPath(rel); }

/**
 * Extra hygiene beyond `buildManifest`'s own exclusions (§6.2).
 *
 * ⚠️ `dist` IS NOT ON THIS LIST, AND MUST NEVER BE.
 * `scripts/heal/exportZip.mjs` has said so since v6.4: "`dist` IS included when
 * packaging." LocAI ships as a BUILT APP — the supplied v6.6.6 baseline carries
 * 93 files of `dist` (fonts, wasm, assets, index.html) and without them the
 * package is source code, not a product you can run. An earlier version of this
 * file listed `dist` as build debris and shipped a ZIP less than half the size
 * of the baseline. Identity and deliverable are different questions: the
 * candidate FINGERPRINT excludes build output (a rebuild must not change what
 * was qualified), and the ARCHIVE includes it (the owner must be able to run
 * what was qualified).
 */
const HYGIENE = [/^\.git(\/|$)/, /^node_modules(\/|$)/, /^\.locai(\/|$)/, /^\.cache(\/|$)/, /(^|\/)\.DS_Store$/, /^coverage(\/|$)/, /\.tsbuildinfo$/];
const hygienic = rel => !HYGIENE.some(re => re.test(rel));
/** Build output: shipped in the archive, excluded from identity. */
const isBuiltOutput = rel => /^dist(\/|$)/.test(rel);

/**
 * The normalized candidate file set and its fingerprint, computed exactly the
 * way `bench/lanes.ts identifyInput` computes it for a directory.
 */
export function candidateIdentity(dir) {
  const manifest = buildManifest(dir);
  /* v6.6.6.5 Gate K — canonical order, explicitly, whatever order the manifest keeps. */
  const entries = manifestFingerprintEntries(manifest.files, isCandidateSource);
  return {
    fileCount: entries.length,
    sha256: createHash('sha256').update(JSON.stringify(entries)).digest('hex'),
    files: entries.map(([f]) => f),
  };
}

/**
 * The same identity, recomputed FROM A ZIP. Reading the archive rather than the
 * directory is the whole point: it proves what is actually inside the file the
 * owner receives, not what was on disk when we meant to build it.
 */
export function zipCandidateIdentity(zipPath) {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries().filter(e => !e.isDirectory);
  const firstSegments = new Set(entries.map(e => e.entryName.split('/')[0]));
  const packageRoot = firstSegments.size === 1 && entries.every(e => e.entryName.includes('/')) ? [...firstSegments][0] : '';
  const files = [];
  for (const e of entries) {
    const rel = packageRoot ? e.entryName.slice(packageRoot.length + 1) : e.entryName;
    /* Identity is SOURCE identity: built output is excluded here so that
       rebuilding does not change what was qualified. It is still shipped. */
    if (isQualificationOutput(rel) || isBuiltOutput(rel) || !hygienic(rel)) continue;
    files.push([rel, createHash('sha256').update(e.getData()).digest('hex')]);
  }
  /* v6.6.6.5 Gate K — the SAME canonical comparator the tree side uses. */
  files.sort((a, b) => canonicalPathCompare(a[0], b[0]));
  return { fileCount: files.length, sha256: createHash('sha256').update(JSON.stringify(files)).digest('hex'), files: files.map(([f]) => f) };
}

/**
 * Everything the archive ships: the normalized source set PLUS the built app.
 * `buildManifest` deliberately skips `dist` (it is never model-visible), so the
 * built output is walked back in here exactly as `exportZip` does it.
 */
function archiveFileSet(dir) {
  const manifest = buildManifest(dir);
  const source = Object.keys(manifest.files).filter(hygienic);
  const built = [];
  const distRoot = join(dir, 'dist');
  if (existsSync(distRoot)) {
    const walk = sub => {
      for (const entry of readdirSync(join(distRoot, sub), { withFileTypes: true })) {
        const rel = sub ? `${sub}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(rel);
        else built.push(`dist/${rel}`);
      }
    };
    walk('');
  }
  return [...source, ...built].sort();
}

/**
 * Write the candidate archive — source set plus the built app — with no
 * qualification manifest involved.
 *
 * ⚠️ Freezing a baseline is NOT a release. The baseline freeze route used to
 * call `packageRelease`, which demands a promoted manifest to compare against;
 * with no such manifest it threw before the archive was written and
 * "Accept as Baseline" reported "could not be archived". Archiving and
 * verifying-against-a-release are separate jobs, so they are separate
 * functions. `packageRelease` is this plus the release gate.
 */
export function writeCandidateArchive(dir, out) {
  const shipped = archiveFileSet(dir);
  const zip = new AdmZip();
  for (const rel of shipped) {
    const abs = join(dir, rel);
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    zip.addFile(rel, readFileSync(abs));
  }
  zip.writeZip(out);
  return { files: shipped.length, built: shipped.filter(isBuiltOutput).length };
}

export function packageRelease({ dir = root, out, promotedManifestPath, sourceOnly = false } = {}) {
  const promoted = JSON.parse(readFileSync(promotedManifestPath, 'utf8'));
  const expected = promoted.inputs?.find(i => i.role === 'candidate');
  if (!expected?.sha256) throw new Error('The promoted manifest has no candidate identity; there is nothing to package against.');

  /* §6 — a release without its built app is not a release. Refuse early and
     say what to run, rather than shipping half a product. */
  // Opt-in clean source distribution requested by the frozen v6.8.1 plan.
  // Default built-product packaging and its hard dist gate remain unchanged.
  const shipped = archiveFileSet(dir).filter(rel => !sourceOnly || !isBuiltOutput(rel));
  const built = shipped.filter(isBuiltOutput);
  if (!sourceOnly && !built.includes('dist/index.html')) {
    throw new Error('The candidate has no built app in dist/. Run `npm run build` on this exact tree, then package again — LocAI ships as a built product.');
  }

  const zip = new AdmZip();
  const declaredVersion = existsSync(join(dir, 'package.json'))
    ? JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version
    : 'test';
  const packageRoot = `LocAI-studio_v${declaredVersion}`;
  for (const rel of shipped) {
    const abs = join(dir, rel);
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    zip.addFile(`${packageRoot}/${rel}`, readFileSync(abs));
  }
  zip.writeZip(out);

  /* §6.3 — the hard gate. Recompute from the archive and compare. */
  const packaged = zipCandidateIdentity(out);
  const match = packaged.sha256 === expected.sha256 && packaged.fileCount === (expected.fileCount ?? packaged.fileCount);
  const report = [
    sourceOnly ? `Clean source distribution: dist/ excluded by explicit release option` : `Built app shipped:      ${built.length} files (dist/)`,
    `Source files shipped:   ${shipped.length - built.length}`,
    `Recorded candidate SHA: ${expected.sha256}`,
    `Packaged candidate SHA: ${packaged.sha256}`,
    `Recorded file count:    ${expected.fileCount ?? '(not recorded)'}`,
    `Packaged file count:    ${packaged.fileCount}`,
    match ? 'MATCH' : 'MISMATCH — NOT RELEASABLE',
  ];
  return { ok: match, out, packageRoot, packaged, expected, report, bytes: statSync(out).size };
}

/* Run as a CLI only when invoked by name. Bundlers rewrite `import.meta.url`,
   so the usual identity check fires inside a test bundle too. */
if ((process.argv[1] ?? '').endsWith('release-package.mjs')) {
  const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const out = process.argv[2] || join(root, `LocAI-studio_v${version}.zip`);
  const promotedManifestPath = join(root, `docs/qualification/v${version}-qualification.json`);
  const r = packageRelease({ out, promotedManifestPath, sourceOnly: process.argv.includes('--source-only') });
  for (const line of r.report) console.log(`  ${line}`);
  console.log(`  ${(r.bytes / 1048576).toFixed(1)} MB total`);
  if (!r.ok) {
    console.error('\n  Refusing to deliver: the packaged tree is not the tree that was qualified.');
    console.error('  Re-run typecheck, production build and the Full Release Bench on the current tree, promote, then package again.');
    process.exit(1);
  }
  const manifest = JSON.parse(readFileSync(promotedManifestPath, 'utf8'));
  writeFileSync(`${out}.identity.json`, JSON.stringify({ candidateSha256: r.packaged.sha256, fileCount: r.packaged.fileCount, manifestRunId: manifest.runId, qualificationLevel: manifest.qualificationLevel }, null, 2));
  console.log('  MATCH — the shipped ZIP matches the recorded candidate tree.');
}
