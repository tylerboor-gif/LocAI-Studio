// Repository hygiene check (house rules 8 and 11).   node --test scripts/check-no-artifacts.test.mjs
// Behaviour of the rules over made-up paths and sizes; the last test runs the real check on this checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { artifactProblems, hygieneProblems, loadAllowlistFile, trackedFiles, FIXTURE_MAX_BYTES, BUILD_FOLDER_MAX_BYTES, DOC_FILE_MAX_BYTES } from './check-no-artifacts.mjs';

const rules = (files, opts) => hygieneProblems(files, opts).map(p => `${p.rule} ${p.path}`);

test('evidence-style files are refused anywhere outside app assets and small fixtures', () => {
  const files = ['docs/build-contract/v6.8.6.4/screens/after.png', 'tests/mounted-ui/run.log', 'docs/x/report.tar.gz', 'src/utils/tai/capture.webm',
    'tests/support/trace.har', 'server/dump.pcap', 'scripts/probe/out.ndjson', 'RESUME-receipt.pdf', 'attachments/image.png',
    'public/icon.png', 'src/assets/logo.png', 'scripts/tai-native/fixture-look/a.png', 'tests/support/fixtures/look.png', 'src/utils/hub.ts', 'docs/HOUSE_RULES.md'];
  assert.deepEqual(artifactProblems(files), files.slice(0, 9));
});

test('a fixture is a small test input; a large one is evidence', () => {
  assert.deepEqual(artifactProblems(['tests/support/fixtures/look.png'], { sizeOf: () => 10_000 }), []);
  assert.deepEqual(artifactProblems(['tests/live-session/fixtures/clip.wav'], { sizeOf: () => FIXTURE_MAX_BYTES }), []);
  assert.deepEqual(rules(['tests/support/fixtures/huge.png'], { sizeOf: () => FIXTURE_MAX_BYTES + 1 }), ['EVIDENCE tests/support/fixtures/huge.png']);
});

test('receipt JSON in a run-output folder is refused; ordinary and fixture JSON is not', () => {
  const files = ['scripts/probe/receipts/r1.json', 'tests/mounted-ui/smoke/round-1.json', 'src/data/runs/a.json',
    'scripts/quick-lane-data.json', 'tests/support/fixtures/receipts/sample.json', 'package.json'];
  assert.deepEqual(rules(files), ['RECEIPT scripts/probe/receipts/r1.json', 'RECEIPT tests/mounted-ui/smoke/round-1.json', 'RECEIPT src/data/runs/a.json']);
});

test('docs/ holds text documents of a sane size, and build documents live in their version folder', () => {
  const big = new Set(['docs/build-contract/v1/BIG.md']);
  const sizeOf = f => big.has(f) ? DOC_FILE_MAX_BYTES + 1 : 1_000;
  const files = ['docs/TESTING.md', 'docs/README_WINDOWS.txt', 'docs/build-contract/v1/register.html', 'docs/reference/mock.html',
    'docs/notes.html', 'docs/engineering/x.json', 'docs/reference/mock.tsx', 'docs/build-contract/v1/BIG.md', 'docs/build-contract/LOOSE_PLAN.md'];
  assert.deepEqual(rules(files, { sizeOf }), ['DOC_TYPE docs/notes.html', 'DOC_TYPE docs/engineering/x.json', 'DOC_TYPE docs/reference/mock.tsx',
    'DOC_SIZE docs/build-contract/v1/BIG.md', 'LOOSE_PLAN docs/build-contract/LOOSE_PLAN.md', 'FOLDER docs/build-contract/v1/']);
});

test('a build folder over the limit fails as one problem; a named folder limit raises only that folder', () => {
  const files = ['docs/build-contract/v1/a.md', 'docs/build-contract/v1/b.md', 'docs/build-contract/v2/a.md', 'docs/build-contract/v2/b.md'];
  const sizeOf = () => BUILD_FOLDER_MAX_BYTES / 2 + 1;
  assert.deepEqual(rules(files, { sizeOf }), ['FOLDER docs/build-contract/v1/', 'FOLDER docs/build-contract/v2/']);
  assert.deepEqual(rules(files, { sizeOf, folderLimits: { 'docs/build-contract/v2': BUILD_FOLDER_MAX_BYTES * 2 } }), ['FOLDER docs/build-contract/v1/']);
  // A grandfathered file is exempt from the type rules but still counts toward its folder.
  assert.deepEqual(rules(files, { sizeOf, allow: new Set(['docs/build-contract/v1/a.md']) }), ['FOLDER docs/build-contract/v1/', 'FOLDER docs/build-contract/v2/']);
});

test('grandfathered files pass the type rules', () => {
  assert.deepEqual(artifactProblems(['docs/old.png', 'docs/engineering/x.json'], { allow: new Set(['docs/old.png', 'docs/engineering/x.json']) }), []);
});

test('this checkout passes, and the allowlist only names tracked files', () => {
  const r = spawnSync(process.execPath, ['scripts/check-no-artifacts.mjs'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const tracked = new Set(trackedFiles());
  const { files, folderLimits } = loadAllowlistFile();
  for (const f of files) assert.ok(tracked.has(f), `stale allowlist entry ${f}`);
  for (const folder of Object.keys(folderLimits)) assert.ok([...tracked].some(f => f.startsWith(folder + '/')), `stale folder limit ${folder}`);
});
