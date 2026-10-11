// v6.6.6.5 Gate K — package fingerprint ordering, fixed at the source.
// Reproduces the reissue failure: sibling folders `v6664` and `v6664-reissue`.
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { candidateIdentity, zipCandidateIdentity } from '../../scripts/release-package.mjs';
import { buildManifest } from '../../scripts/heal/manifest.mjs';
import { identifyInput } from '../../src/utils/bench/lanes';
import { proves, finishEvidenceSuite } from '../support/evidence';

const FILES: Array<[string, string]> = [
  ['package.json', '{"name":"t","version":"1.0.0"}'],
  ['tests/v6664/a.ts', 'export const a = 1;'],
  ['tests/v6664-reissue/b.ts', 'export const b = 2;'],
  ['tests/v6664.r/c.ts', 'export const c = 3;'],
  ['src/x.ts', 'export {};'],
];
function tree(order: Array<[string, string]>, tweak?: [string, string]): string {
  const root = mkdtempSync(join(tmpdir(), 'locai-k-'));
  for (const [rel, text] of order) {
    mkdirSync(join(root, rel, '..'), { recursive: true });
    writeFileSync(join(root, rel), tweak && tweak[0] === rel ? tweak[1] : text);
  }
  return root;
}
/** Zip a tree the way the packager lays it out: `<root>/<rel>`, entries in WALK order. */
function zipOf(root: string): string {
  const zip = new AdmZip();
  for (const [rel] of Object.entries(buildManifest(root).files)) zip.addFile(`LocAI-studio_v1.0.0/${rel}`, Buffer.from(FILES.find(f => f[0] === rel)![1]));
  const out = join(root, '..', `${root.split('/').pop()}.zip`);
  zip.writeZip(out);
  return out;
}

proves({ claim: 'package.fingerprint_order', id: 'v6665.k.canonical_manifest_order', evidence: 'production-behavior', sourceRef: 'scripts/heal/manifest.mjs buildManifest' }, () => {
  const keys = Object.keys(buildManifest(tree(FILES)).files);
  const sorted = [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(keys, sorted, 'the manifest emits canonical code-unit order, not walk order');
  assert.ok(keys.indexOf('tests/v6664-reissue/b.ts') < keys.indexOf('tests/v6664/a.ts'), "'-' sorts before '/', as in a full-path sort");
});

proves({ claim: 'package.fingerprint_order', id: 'v6665.k.tree_equals_zip', evidence: 'production-behavior', sourceRef: 'scripts/release-package.mjs candidateIdentity vs zipCandidateIdentity' }, () => {
  const root = tree(FILES);
  const t = candidateIdentity(root);
  const z = zipCandidateIdentity(zipOf(root));
  assert.equal(z.fileCount, t.fileCount);
  assert.equal(z.sha256, t.sha256, 'the exact reissue failure: tree and ZIP identities now agree for v6664 / v6664-reissue');
});

proves({ claim: 'package.fingerprint_order', id: 'v6665.k.stable_and_sensitive', evidence: 'production-behavior', sourceRef: 'scripts/release-package.mjs candidateIdentity' }, () => {
  const a = candidateIdentity(tree(FILES));
  const b = candidateIdentity(tree([...FILES].reverse()));
  assert.equal(a.sha256, b.sha256, 'identical content → identical fingerprint, whatever order it was written in');
  const c = candidateIdentity(tree(FILES, ['tests/v6664-reissue/b.ts', 'export const b = 3;']));
  assert.notEqual(c.sha256, a.sha256, 'changed content → changed fingerprint');
  const d = candidateIdentity(tree([...FILES, ['tests/v6664-x/d.ts', '1']]));
  assert.notEqual(d.sha256, a.sha256, 'an added file → changed fingerprint');
});

proves({ claim: 'package.fingerprint_order', id: 'v6665.k.bench_agrees', evidence: 'production-behavior', sourceRef: 'src/utils/bench/lanes.ts identifyInput' }, () => {
  const root = tree(FILES);
  const bench = identifyInput('candidate', root) as { sha256: string };
  assert.equal(bench.sha256, candidateIdentity(root).sha256, 'a Test Bench promotion and the packager fingerprint the same tree identically');
});

finishEvidenceSuite('v6.6.6.5 Gate K — package fingerprint ordering');
