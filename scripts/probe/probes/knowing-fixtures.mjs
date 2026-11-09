// Probe (v6.8.6.5, stage knowing-a / knowing-b): the Knowing II synthetic fixture tests, run on the owner's Mac against the
// checked-out commit. Fixtures only: no real mail, documents or paid calls. Posts counts and a code, never test output.
// Each gate adds its fixture test files to KNOWING_FIXTURES. An empty list is NOT RUN (NOT_BUILT_YET), never a pass.
import { join } from 'node:path';
import { KIT_ROOT } from '../kit.mjs';

/** Gate by gate. Paths are repository-relative test files run with the bundled test runner. */
export const KNOWING_FIXTURES = Object.freeze([
  // Gate 2
  'tests/storage-integrity/v6865-source-identity.ts',
  'tests/storage-integrity/v6865-restore-integrity.ts',
  // Gate 3
  'tests/storage-integrity/v6865-memory-integrity.ts',
  'tests/storage-integrity/v6865-search-integrity.ts',
  'tests/storage-integrity/v6865-document-integrity.ts',
  'tests/mounted-ui/v6865-preview-revisions.tsx',
  // Gate 4
  'tests/live-session/v6865-coverage-truth.ts',
  'tests/live-session/v6865-model-saw.ts',
  'tests/live-session/v6865-privacy-follows-data.ts',
  'tests/live-session/v6864-mail-containment.ts',
  // Gate 5
  'tests/live-session/v6865-live-beats-background.ts',
  // Checkpoint A follow-up: model context linked to receipts and the Ledger
  'tests/mounted-ui/v6865-model-context-link.tsx',
  // Gate 6: the Shelf
  'tests/storage-integrity/v6865-shelf.ts',
  'tests/mounted-ui/v6865-shelf-panel.tsx',
  // Close
  'tests/live-session/v6865-keep-ready.ts',
]);

export async function run(ctx, { files = KNOWING_FIXTURES, runTest } = {}) {
  if (!files.length) return { status: 'not-run', code: 'NOT_BUILT_YET', metrics: { files: 0 } };
  const exec = runTest ?? (await import(join(KIT_ROOT, 'scripts', 'run-bundled-test.mjs'))).runBundledTest;
  let passed = 0, failed = 0;
  const t = performance.now();
  for (const f of files) {
    let code = 1;
    try { code = await exec(f, `probe-${f.replace(/\W+/g, '-')}`); } catch { code = 1; }
    if (code === 0) passed++; else failed++;
  }
  return { status: failed ? 'fail' : 'pass', code: failed ? 'FIXTURE_FAILED' : 'OK', durationMs: performance.now() - t, metrics: { files: files.length, passed, failed } };
}
