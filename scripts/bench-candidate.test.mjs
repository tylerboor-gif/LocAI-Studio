// v6.8.7.5 Gate 10 item 6 (F11/C3) — the Bench tests the candidate, not the live folder.
// First proof: run from a healthy live tree, the real `bench-run.mjs` fails a deliberately broken candidate and passes main.
// Before this gate the lanes ran in process.cwd(), so the broken candidate would have passed on the healthy live tree.
// $0: the case run is `version` (scripts/check-version.mjs), a real Bench case; nothing reaches a network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { candidateFolder } from './bench-candidate.mjs';

const repo = resolve(new URL('..', import.meta.url).pathname);
const MAIN = spawnSync('git', ['rev-parse', '--verify', '-q', 'origin/main'], { cwd: repo }).status === 0 ? 'origin/main' : 'HEAD';
const FILES = ['package.json', 'src/types.ts', 'scripts/check-version.mjs'];
/** The files the `version` case reads, exactly as committed on main. */
function mainTree() {
  const dir = mkdtempSync(join(tmpdir(), 'locai-bench-candidate-'));
  const tar = execFileSync('git', ['archive', MAIN, ...FILES], { cwd: repo, maxBuffer: 64 << 20 });
  const x = spawnSync('tar', ['-x', '-C', dir], { input: tar });
  assert.equal(x.status, 0, String(x.stderr));
  return dir;
}
const bench = (live, candidate) => spawnSync(process.execPath, [join(repo, 'scripts/bench-run.mjs'), '--candidate', candidate, '--profile', 'checkpoint', '--lanes', 'core', '--cases', 'version'],
  { cwd: live, encoding: 'utf8', timeout: 120_000 });
const verdictLine = (out) => out.split('\n').find(l => /^\s+version: /.test(l))?.trim();

test('a deliberately broken candidate fails while main passes, run from the same healthy live folder', () => {
  const live = mainTree();
  const main = mainTree();
  const broken = mainTree();
  const types = join(broken, 'src/types.ts');
  writeFileSync(types, readFileSync(types, 'utf8').replace(/export const APP_VERSION = '([^']+)'/, "export const APP_VERSION = '0.0.0-broken'"));

  const bad = bench(live, broken);
  assert.match(bad.stdout, /lanes run in the candidate's folder \(folder\)/);
  assert.equal(verdictLine(bad.stdout)?.startsWith('version: PROVEN'), false, `broken candidate must not pass: ${verdictLine(bad.stdout)}\n${bad.stderr}`);
  assert.match(verdictLine(bad.stdout) ?? '', /\(exit 1\)$/, 'the version check ran in the broken candidate and failed there');

  const good = bench(live, main);
  assert.equal(verdictLine(good.stdout), 'version: PROVEN (exit 0)', `main passes: ${good.stdout.slice(-400)}\n${good.stderr}`);

  // The live folder itself is healthy: run with no --candidate it passes too (the old behaviour, unchanged when no candidate is named).
  const self = spawnSync(process.execPath, [join(repo, 'scripts/bench-run.mjs'), '--profile', 'checkpoint', '--lanes', 'core', '--cases', 'version'], { cwd: live, encoding: 'utf8', timeout: 120_000 });
  assert.match(self.stdout, /lanes run in the candidate's folder \(live\)/);
  assert.equal(verdictLine(self.stdout), 'version: PROVEN (exit 0)');
});

test('a candidate archive is unpacked under .locai and run there; a candidate folder gets the live dependencies linked', async () => {
  const live = mainTree();
  execFileSync('mkdir', ['-p', join(live, 'node_modules')]);
  const folder = mainTree();
  const f = await candidateFolder(folder, { liveRoot: live });
  assert.deepEqual([f.folder, f.kind, f.linkedDependencies], [folder, 'folder', true]);
  assert.ok(lstatSync(join(folder, 'node_modules')).isSymbolicLink());
  const AdmZip = (await import('adm-zip')).default;
  const zip = new AdmZip(); for (const p of FILES) zip.addLocalFile(join(folder, p), p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const archive = join(mkdtempSync(join(tmpdir(), 'locai-bench-zip-')), 'candidate.zip'); zip.writeZip(archive);
  const a = await candidateFolder(archive, { liveRoot: live });
  assert.equal(a.kind, 'archive');
  assert.ok(a.folder.startsWith(join(live, '.locai', 'bench-candidates')));
  assert.ok(existsSync(join(a.folder, 'src/types.ts')));
  const again = await candidateFolder(archive, { liveRoot: live });
  assert.equal(again.folder, a.folder, 'the same archive is unpacked once');
  const self = await candidateFolder('', { liveRoot: live });
  assert.deepEqual([self.kind, self.linkedDependencies], ['live', false]);
  await assert.rejects(candidateFolder(join(live, 'nope'), { liveRoot: live }), /candidate not found/);
});
