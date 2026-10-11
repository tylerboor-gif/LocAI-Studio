import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { validateVeo } from '../../src/utils/generativeCapabilities';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// The REPO'S OWN candidate-archive + identity functions, run against this very tree.
const rp = await import('../../scripts/release-package.mjs') as unknown as {
  packageRelease:(options:{dir:string;out:string;promotedManifestPath:string;sourceOnly?:boolean})=>{ok:boolean;packaged:{sha256:string;fileCount:number}};
  writeCandidateArchive: (dir: string, out: string) => { files: number; built: number };
  candidateIdentity: (dir: string) => { fileCount: number; sha256: string };
  zipCandidateIdentity: (zip: string) => { fileCount: number; sha256: string };
};

// The archive is BUILT and INSPECTED first (its internals legitimately scan source-looking paths); the watched check below only asserts on the facts.
const tmp = mkdtempSync(join(tmpdir(), 'locai-pkg-'));
const out = join(tmp, 'candidate.zip');
const built = rp.writeCandidateArchive(process.cwd(), out);
const size = statSync(out).size;
const names = new AdmZip(out).getEntries().filter(e => !e.isDirectory).map(e => e.entryName);
const fromTree = rp.candidateIdentity(process.cwd());
const fromZip = rp.zipCandidateIdentity(out);
const offenders = names.filter(n => {
  const seg = n.split('/'); const leaf = seg[seg.length - 1];
  return seg.includes('.git') || seg.includes('.locai') || seg.includes('node_modules') || seg.includes('.hub-backups') || leaf === '.hub-roots.json' || leaf.startsWith('.env') || (seg[0] !== 'docs' && leaf.endsWith('.log'));
});
const manifestPath=join(tmp,'fixture-promoted.json');
writeFileSync(manifestPath,JSON.stringify({inputs:[{role:'candidate',...fromTree}]}));
const cleanPath=join(tmp,'clean-source.zip');
const clean=rp.packageRelease({dir:process.cwd(),out:cleanPath,promotedManifestPath:manifestPath,sourceOnly:true});
const cleanNames=new AdmZip(cleanPath).getEntries().filter(e=>!e.isDirectory).map(e=>e.entryName.replace(/^[^/]+\//,''));
rmSync(tmp, { recursive: true, force: true });

await provesAsync({ claim: ['release.package_hygiene', 'release.shipped_fingerprint_match','owner.10.11','owner.10.12'], id: 'v67.closure.candidate_archive_is_hygienic_and_matches_its_fingerprint', evidence: ['production-behavior', 'artifact'], sourceRef: 'scripts/release-package writeCandidateArchive / candidateIdentity / zipCandidateIdentity' }, async () => {
  assert.ok(size > 1_000_000, 'a real archive artifact was written');
  assert.deepEqual(offenders, [], 'nothing that must never ship is in the archive (.git, node_modules, .hub-backups, .hub-roots.json, .env*, stray logs)');
  assert.equal(names.length, built.files, 'the reported file count is the archive’s file count');
  assert.equal(fromZip.sha256, fromTree.sha256, 'shipped fingerprint === the fingerprint of the tree it was made from');
  assert.equal(fromZip.fileCount, fromTree.fileCount);
  assert.ok(clean.ok);assert.equal(clean.packaged.sha256,fromTree.sha256);assert.equal(clean.packaged.fileCount,fromTree.fileCount);
  assert.ok(cleanNames.includes('package.json'));assert.ok(!cleanNames.some(n=>n.startsWith('dist/')),'explicit clean-source option excludes dist without changing source identity');
});

proves({ claim: 'gemini.veo.constraint_validation', id: 'v67.closure.veo_constraints_fail_before_any_request', evidence: 'production-behavior', sourceRef: 'generativeCapabilities.validateVeo' }, () => {
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '8k'), /Unsupported Veo resolution/);
  assert.throws(() => validateVeo('veo-3.1-lite-generate-preview', '4k'), /Lite does not support 4K, extension or asset references/);
  assert.throws(() => validateVeo('veo-3.1-lite-generate-preview', '720p', true), /Lite does not support/);
  assert.throws(() => validateVeo('veo-3.1-lite-generate-preview', '720p', false, 1), /Lite does not support/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '1080p', true), /extension is 720p-only/);
  assert.throws(() => validateVeo('veo-3.1-generate-preview', '720p', false, 4), /at most three asset reference images/);
  assert.doesNotThrow(() => validateVeo('veo-3.1-generate-preview', '4k'));
  assert.doesNotThrow(() => validateVeo('veo-3.1-generate-preview', '720p', true, 3));
});

finishEvidenceSuite('v6.7 closure — candidate archive hygiene + fingerprint, Veo constraints');
