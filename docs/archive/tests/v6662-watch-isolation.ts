// v6.6.6.2 Gate D — prove Vite distinguishes runtime staging from source.
// This runs the real project Vite config. It writes only a unique runtime
// probe and a unique source probe, then removes both before exiting.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { proves, finishEvidenceSuite } from './support/evidence';

proves({
  claim: 'selfbuild.runtime_watch_isolation',
  id: 'selfbuild.watch.config_ignores_only_locai_runtime_state',
  evidence: 'production-callsite',
  sourceRef: 'vite.config.ts server.watch.ignored',
}, () => {
  const config = readFileSync('vite.config.ts', 'utf8');
  assert.match(config, /RUNTIME_WATCH_IGNORES = \['\*\*\/\.locai\/\*\*'\]/);
  assert.match(config, /watch:\s*\{\s*ignored: \[\.\.\.RUNTIME_WATCH_IGNORES\]/);
  assert.doesNotMatch(config, /ignored:[\s\S]{0,100}\*\*\/src\/\*\*/,
    'real source must remain watched');
});

proves({
  claim: 'selfbuild.runtime_watch_isolation',
  id: 'selfbuild.watch.real_vite_observes_source_but_not_locai_staging',
  evidence: 'production-behavior',
  sourceRef: 'vite.config.ts loaded by Vite createServer watcher',
}, () => {
  const run = spawnSync(process.execPath, ['scripts/probe-runtime-watch.mjs'], {
    cwd: process.cwd(), encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const result = JSON.parse(run.stdout.trim()) as { runtimeSeen: boolean; sourceSeen: boolean };
  assert.equal(result.runtimeSeen, false,
    'contained staging under .locai must not enter the Vite watcher');
  assert.equal(result.sourceSeen, true,
    'the narrow runtime ignore must not hide real source changes');
});

finishEvidenceSuite('v6662 Gate D watcher isolation');
