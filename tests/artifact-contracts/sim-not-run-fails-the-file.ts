// v6.8.6 corrective — NOT RUN is never a PASS. A check that depends on a Swift simulation which did not run fails its file
// with the reason; the five simulation CLIs exit nonzero for NOT RUN; no live-session file still logs NOT RUN and moves on.
// $0: no provider call. Child processes keep this file's own evidence counts clean.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const evidenceModule = resolve('tests/support/evidence.ts');
const dir = mkdtempSync(join(tmpdir(), 'locai-not-run-'));
const env = { ...process.env, LOCAI_EVIDENCE_FILE: '' };
let children = 0;

// Bundles a small child file that uses the real evidence helpers (esbuild CLI, so this test does not bundle esbuild), runs
// it, and reports how it ended.
function runChild(body: string): { status: number | null; stdout: string; stderr: string } {
  const source = join(dir, `child-${children}.ts`), out = join(dir, `child-${children++}.mjs`);
  writeFileSync(source, `import { notRun, provesRan, finishEvidenceSuite } from ${JSON.stringify(evidenceModule)};\n${body}\n`);
  const bundled = spawnSync(resolve('node_modules/.bin/esbuild'), [source, '--bundle', '--platform=node', '--format=esm', `--outfile=${out}`, '--log-level=error'], { encoding: 'utf8' });
  assert.equal(bundled.status, 0, bundled.stderr);
  const r = spawnSync(process.execPath, [out], { encoding: 'utf8', env });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const REASON = 'Swift toolchain missing: LOCAI_SWIFTC not set, and no swiftc on PATH';

proves({ claim: ['v685.ambient_listening'], id: 'v6.8.6.corrective.not_run_fails_the_file', evidence: 'source-static', sourceRef: 'tests/support/evidence.ts notRun/provesRan: NOT RUN is recorded as a failed assertion and the file exits nonzero' }, () => {
  // A NOT RUN makes the file exit 1 and names the reason.
  const notRunFile = runChild(`notRun({ claim: ['v685.ambient_listening'], id: 'selftest.not_run', evidence: 'artifact', sourceRef: 'selftest' }, ${JSON.stringify(REASON)});\nfinishEvidenceSuite('selftest');`);
  assert.equal(notRunFile.status, 1, `a NOT RUN must fail the file: ${notRunFile.stdout}${notRunFile.stderr}`);
  assert.match(notRunFile.stderr, /FAIL selftest\.not_run .*NOT RUN: Swift toolchain missing: LOCAI_SWIFTC not set/);

  // provesRan never runs the check when its simulation did not run, and that is a failed file.
  const skippedCheck = runChild(`provesRan({ claim: ['v685.ambient_listening'], id: 'selftest.skipped', evidence: 'artifact', sourceRef: 'selftest' }, false, ${JSON.stringify(REASON)}, () => { throw new Error('the check ran without its simulation'); });\nfinishEvidenceSuite('selftest');`);
  assert.equal(skippedCheck.status, 1, `${skippedCheck.stdout}${skippedCheck.stderr}`);
  assert.doesNotMatch(skippedCheck.stderr, /the check ran without its simulation/);

  // Control: when the simulation ran and the check holds, the same helper passes the file.
  const ranFile = runChild(`provesRan({ claim: ['v685.ambient_listening'], id: 'selftest.ran', evidence: 'artifact', sourceRef: 'selftest' }, true, undefined, () => {});\nfinishEvidenceSuite('selftest');`);
  assert.equal(ranFile.status, 0, `${ranFile.stdout}${ranFile.stderr}`);
  assert.match(ranFile.stdout, /PASS selftest\.ran/);
});

proves({ claim: ['v685.ambient_listening'], id: 'v6.8.6.corrective.sim_clis_exit_nonzero_on_not_run', evidence: 'artifact', sourceRef: 'scripts/tai-native/{ambient,bargein,voice-input,shortcuts,screen-geometry}-sim.mjs with no toolchain' }, () => {
  for (const sim of ['ambient-sim', 'bargein-sim', 'voice-input-sim', 'shortcuts-sim', 'screen-geometry-sim']) {
    const r = spawnSync(process.execPath, [`scripts/tai-native/${sim}.mjs`], { encoding: 'utf8', env: { PATH: '', LOCAI_SWIFTC: '' } });
    assert.equal(r.status, 1, `${sim}: NOT RUN must exit nonzero, got ${r.status}`);
    assert.match(r.stdout, /^NOT RUN — Swift toolchain missing: LOCAI_SWIFTC not set/m, sim);
  }
});

proves({ claim: ['v685.ambient_listening'], id: 'v6.8.6.corrective.no_live_session_file_logs_not_run_and_moves_on', evidence: 'source-static', sourceRef: 'tests/live-session/*.ts: NOT RUN goes through notRun/provesRan, never console.log' }, () => {
  const files = readdirSync('tests/live-session').filter(f => /\.tsx?$/.test(f)).map(f => `tests/live-session/${f}`);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /console\.log\(\s*[`'"]NOT RUN/, `${f} logs NOT RUN and would pass`);
});

finishEvidenceSuite('v6.8.6 corrective — NOT RUN fails the file that depends on it');
