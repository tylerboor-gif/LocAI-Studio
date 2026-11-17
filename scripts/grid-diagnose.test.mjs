// scripts/grid-diagnose.mjs names the one cause a grid run stopped on. The log lines below are excerpts of the real
// runs' shape (prefix, timestamp, echoed script, stack trace), shortened; no run log is committed (house rule 8).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLine, diagnoseLog, failingStep } from './grid-diagnose.mjs';

const T = '2026-11-15T16:20:27.0000000Z ';
const line = s => `independent-grid\tUNKNOWN STEP\t${T}${s}`;
const echo = s => line(`\x1b[36;1m${s}\x1b[0m`);
const log = (...rows) => rows.join('\n');

test('cleanLine drops the job and step prefix, the timestamp and colour codes', () => {
  assert.equal(cleanLine(line('\x1b[32m✓ built\x1b[39m')), '✓ built');
  assert.equal(cleanLine('plain'), 'plain');
});

test('the failing step is the output between its "Run" header and the first error; echoed script is ignored', () => {
  const s = failingStep(log(line('##[group]Run first'), line('fine'), line('##[group]Run set -euo pipefail'),
    echo("echo '::error::Environment preflight failed'"), line('boom'), line('##[error]Process completed with exit code 1.')));
  assert.equal(s.failed, true);
  assert.deepEqual(s.lines, ['##[group]Run set -euo pipefail', 'boom', '##[error]Process completed with exit code 1.']);
});

test('attempt 1 shape: Pillow compiled for a Python with no wheel is ENVIRONMENT, with the Python named', () => {
  const d = diagnoseLog(log(line('##[group]Run set -euo pipefail'),
    line('  Building wheel for Pillow (pyproject.toml): finished with status \'error\''),
    line('      creating build/lib.macosx-27.0-arm64-cpython-315/PIL'),
    line('error: failed-wheel-build-for-install'), line('##[error]Process completed with exit code 1.')));
  assert.equal(d.id, 'PYTHON_PILLOW_COMPILE');
  assert.equal(d.kind, 'ENVIRONMENT');
  assert.match(d.cause, /Python 3\.15/);
});

test('attempt 2 shape: the grid step records its exit, so the stop is found before the verify step\'s "absent"', () => {
  const d = diagnoseLog(log(line('##[group]Run set -uo pipefail'),
    line('  if (!out) throw new Error(\'PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: \' + sim + \' \' + (out?.reason ?? \'\'));'),
    line('Error: PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: screen-geometry Swift compile failed'),
    line('##[group]Run set -euo pipefail'), echo("console.error('NOT_RUN_OR_INCOMPLETE: full grid artifacts absent')"),
    line('NOT_RUN_OR_INCOMPLETE: full grid artifacts absent'), line('##[error]Process completed with exit code 1.')));
  assert.equal(d.id, 'NATIVE_SWIFT_COMPILE');
  assert.match(d.cause, /screen-geometry simulation did not compile; this log has no compiler output/);
  assert.equal(d.kind, 'UNKNOWN', 'without the compiler\'s error the script does not guess whose code it is');
});

test('diagnostic shape: an error in main.swift (the scenario driver) is TEST-CODE; in a product file, PRODUCT', () => {
  const swift = file => log(line('##[group]Run node scripts/tai-native/screen-geometry-sim.mjs'),
    line('NOT RUN — Swift compile failed'),
    line('swift-driver version: 1.168.6 Apple Swift version 6.4.2 (swiftlang-6.4.2.1.9 clang-2100.4.1.1)'),
    line(`/var/folders/x3/T/locai-screen-geometry-TO1gnj/${file}:24:74: error: argument passed to call that takes no arguments`),
    line('##[error]Process completed with exit code 1.'));
  const t = diagnoseLog(swift('main.swift'));
  assert.equal(t.id, 'NATIVE_SWIFT_COMPILE');
  assert.equal(t.kind, 'TEST-CODE');
  assert.match(t.cause, /Swift version 6\.4\.2: main\.swift:24:74: error: argument passed to call that takes no arguments/);
  assert.equal(diagnoseLog(swift('ScreenGeometry.swift')).kind, 'PRODUCT');
});

test('a sandbox probe stage names each failing step', () => {
  const d = diagnoseLog(log(line('##[group]Run set -uo pipefail'),
    line('  PASS    Production build · OK · 80827 ms'),
    line('  FAIL    LocAIEvals package compiles with its tests · BUILD_FAILED · 27533 ms'),
    line('##[error]1 probe(s) failed; detail is in the receipt above')));
  assert.equal(d.id, 'PROBE_STAGE');
  assert.match(d.cause, /LocAIEvals package compiles with its tests · BUILD_FAILED$/);
});

test('a grid that ran to the end reports its result; an unrecognised stop is UNKNOWN, never guessed', () => {
  assert.equal(diagnoseLog(log(line('Exact-source automated full grid verified (NOT RELEASE)'))).status, 'PASS');
  const done = diagnoseLog(log(line('##[group]Run set -uo pipefail'), line('EXECUTED 421 (PASS 419) · FAILED 2 · wall 1070 s'),
    line('Bench suites: FAILED tests/mounted-ui/tai-model-cards.tsx, tests/live-session/v684-local-text.ts'),
    line('##[group]Run set -euo pipefail'), line('UNQUALIFIED: missing, failed, reused, skipped, partial or mismatched source evidence'),
    line('##[error]Process completed with exit code 1.')));
  assert.equal(done.id, 'GRID_BLOCKING_FAILURES');
  assert.match(done.cause, /tests\/mounted-ui\/tai-model-cards\.tsx, tests\/live-session\/v684-local-text\.ts$/);
  const u = diagnoseLog(log(line('##[group]Run x'), line('something new happened'), line('##[error]Process completed with exit code 9.')));
  assert.equal(u.id, 'UNRECOGNISED');
  assert.equal(u.kind, 'UNKNOWN');
  assert.match(u.cause, /something new happened/);
});
