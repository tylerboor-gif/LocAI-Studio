/**
 * scripts/heal/packageCandidate.mjs (v6.6.6.1 §5) — THE ONE CANDIDATE PACKAGER.
 *
 * ⚠️ WHAT THIS REPLACES. The launcher had this logic inline and the golden
 * self-build fixture kept a second copy of it. Two implementations of the
 * product boundary means the fixture could pass while production did something
 * else — the exact failure mode this release exists to end. There is now one
 * function; `dev-local.mjs` calls it and the fixture calls it through the same
 * heal transport.
 *
 * Orchestration only: the ZIP comes from `exportZip`, the diff from `diff`, the
 * version from the candidate's own package.json. What is added is the sidecar
 * binding them to the Build Input Receipt, the claim manifest and the final
 * Test Bench run — and the refusal to call a partial bundle a package.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export function canonicalPackageDiffTotals(diff) {
  const changes = diff.changes ?? diff.files ?? [];
  const totals = diff.totals ?? { files: changes.length, added: 0, deleted: 0, edited: 0 };
  if (totals.files !== totals.added + totals.deleted + totals.edited) throw new Error('Canonical workspace diff totals are inconsistent; candidate packaging stopped.');
  return totals;
}

export function packageCandidate(heal, ws, body, { root } = {}) {
  const receipt = body.buildInputReceipt;
  const claims = body.claimManifest;
  const qual = body.qualification;
  if (!receipt?.id || !claims?.sha256 || !qual?.runId) {
    return { ok: false, status: 400, error: 'A candidate package needs the Build Input Receipt, the claim manifest identity and the final Test Bench run id.' };
  }
  const exported = heal.exportZip(ws, {
    version: body.version ? String(body.version) : undefined,
    repoName: body.repoName ? String(body.repoName) : undefined,
  });
  if (!exported?.ok || !exported.path) return { ok: false, status: 409, error: 'The candidate ZIP could not be exported.', exported };

  const zipBytes = readFileSync(exported.path);
  const diff = heal.diff(ws);
  let totals;
  try { totals = canonicalPackageDiffTotals(diff); }
  catch (error) { return { ok: false, status: 409, error: error instanceof Error ? error.message : 'Canonical workspace diff totals are inconsistent; candidate packaging stopped.' }; }

  let version = '';
  try { version = String(JSON.parse(readFileSync(join(ws.repo, 'package.json'), 'utf8')).version ?? ''); } catch { version = ''; }

  const has = rel => (existsSync(join(ws.repo, rel)) ? rel : undefined);
  const versionTag = String(version).replace(/\./g, '_');
  const releaseNotes = ['docs', 'docs/archive'].flatMap(d => {
    try { return readdirSync(join(ws.repo, d)).filter(n => /CHANGELOG|RELEASE/i.test(n) && (!versionTag || n.includes(versionTag))).map(n => `${d}/${n}`); }
    catch { return []; }
  })[0] ?? has('CHANGELOG.md');

  const rel = p => (root ? relative(root, p) : p);
  const record = {
    id: `pkg_${Date.now().toString(36)}`,
    createdAt: Date.now(),
    zip: {
      name: exported.name, path: rel(exported.path),
      sha256: createHash('sha256').update(zipBytes).digest('hex'),
      bytes: zipBytes.length, entries: exported.entries ?? 0, includesDist: !!exported.includesDist,
    },
    version,
    docs: { changelog: has('CHANGELOG.md') ?? has('docs/CHANGELOG.md'), releaseNotes, buildState: has('BUILD_STATE.md') },
    buildInputReceipt: receipt,
    claimManifest: {
      sha256: String(claims.sha256), release: String(claims.release ?? ''),
      parserVersion: String(claims.parserVersion ?? ''), claims: Number(claims.claims ?? 0),
    },
    qualification: {
      runId: String(qual.runId),
      level: qual.level === 'release' ? 'release' : 'checkpoint',
      gate: qual.gate === 'PASS' ? 'PASS' : 'FAIL',
      accounted: Number(qual.accounted ?? 0), total: Number(qual.total ?? 0), unaccounted: Number(qual.unaccounted ?? 0),
    },
    diff: { files: totals.files, added: totals.added, deleted: totals.deleted, edited: totals.edited, changeArtifactId: body.changeArtifactId ? String(body.changeArtifactId) : undefined },
    manifestPath: '', manifestSha256: '',
  };

  const manifestAbs = exported.path.replace(/\.zip$/i, '') + '.package.json';
  const text = JSON.stringify({ ...record, manifestPath: rel(manifestAbs) }, null, 2);
  writeFileSync(manifestAbs, text);
  record.manifestPath = rel(manifestAbs);
  record.manifestSha256 = createHash('sha256').update(text).digest('hex');
  return { ok: true, record };
}
