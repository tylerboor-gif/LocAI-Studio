// v6.8.8.5 session 5 (X5, X1): the ci-browser probe's verdicts. Nothing starts a browser, installs Playwright or runs git:
// `changed`, `playwright`, `exec` and `git` are injected. $0.
//   node --test scripts/probe/probes/ci-browser.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { run, browserChanged, BROWSER_PATHS } from './ci-browser.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ctx = (browser) => ({ root: ROOT, step: { browser }, event: () => {} });
const CHANGED = () => ({ changed: true, base: 'push before abcdef12', files: ['scripts/hub-entry-measure.mjs'] });
const READY = () => ({ ok: true, nodePath: '/x/node_modules', installed: false });
/** An `exec` that never starts anything: answers with the given status and text, and remembers what it was asked. */
const fakeExec = (status, stdout = '', stderr = '') => { const calls = []; const fn = (cmd, args) => { calls.push([cmd, args]); return { status, stdout, stderr }; }; fn.calls = calls; return fn; };
const noExec = () => { throw new Error('nothing may be run when the check does not apply or Playwright is missing'); };
const report = (runs) => `some noise\nHUB ENTRY MEASUREMENT\n${JSON.stringify({ store: { jobRecordBytes: 12_000_000 }, runs })}`;
const usableRun = (label) => ({ label, usable: true, usableMs: 900, wallets: 7, launcherHeldMostAtOnce: 1, longTasks: { untilUsable: { totalMs: 120, longestMs: 60 } } });

test('a push that did not change the check\'s files is not-applicable BROWSER_UNCHANGED and runs nothing', async () => {
  for (const which of Object.keys(BROWSER_PATHS)) {
    const r = await run(ctx(which), { changed: () => ({ changed: false, base: 'push before abcdef12', files: [] }), playwright: () => { throw new Error('must not install'); }, exec: noExec });
    assert.equal(r.status, 'not-applicable', which);
    assert.equal(r.code, 'BROWSER_UNCHANGED', which);
  }
});

test('Playwright that cannot be installed is not-run with its code, never a pass', async () => {
  for (const code of ['PLAYWRIGHT_INSTALL_FAILED', 'CHROMIUM_INSTALL_FAILED']) {
    for (const which of Object.keys(BROWSER_PATHS)) {
      const r = await run(ctx(which), { changed: CHANGED, playwright: () => ({ ok: false, code, why: 'no network' }), exec: noExec });
      assert.equal(r.status, 'not-run', `${which}/${code}: ${JSON.stringify(r)}`);
      assert.equal(r.code, code);
      assert.equal(r.detail.why, 'no network');
    }
  }
});

test('ownership: "# skipped 1" is not-run OWNERSHIP_BROWSER_SKIPPED, never a pass', async () => {
  const exec = fakeExec(0, '# tests 1\n# pass 0\n# fail 0\n# skipped 1\n');
  const r = await run(ctx('ownership'), { changed: CHANGED, playwright: READY, exec });
  assert.equal(r.status, 'not-run', JSON.stringify(r));
  assert.equal(r.code, 'OWNERSHIP_BROWSER_SKIPPED');
  assert.equal(r.metrics.skipped, 1);
  assert.deepEqual(exec.calls[0][1], ['--test', 'scripts/hub-ownership-browser.test.mjs'], 'it runs the lock test by name');
});

test('ownership: a run with no passing test and nothing skipped is not-run too (zero tests is not a pass)', async () => {
  const r = await run(ctx('ownership'), { changed: CHANGED, playwright: READY, exec: fakeExec(0, '# tests 0\n# pass 0\n# fail 0\n# skipped 0\n') });
  assert.equal(r.status, 'not-run', JSON.stringify(r));
});

test('ownership: "# pass 3" and "# fail 0" is a pass with its counts', async () => {
  const r = await run(ctx('ownership'), { changed: CHANGED, playwright: () => ({ ok: true, nodePath: '/x', installed: true }), exec: fakeExec(0, '# tests 3\n# pass 3\n# fail 0\n# skipped 0\n') });
  assert.equal(r.status, 'pass', JSON.stringify(r));
  assert.equal(r.code, 'OK');
  assert.deepEqual(r.metrics, { pass: 3, fail: 0, skipped: 0, installedNow: 1 });
});

test('ownership: a failing run is a fail, whether by a non-zero exit or by "# fail N"', async () => {
  for (const [status, out] of [[1, '# pass 1\n# fail 2\n# skipped 0\n'], [1, ''], [0, '# pass 2\n# fail 1\n# skipped 0\n']]) {
    const r = await run(ctx('ownership'), { changed: CHANGED, playwright: READY, exec: fakeExec(status, out) });
    assert.equal(r.status, 'fail', `${status} ${JSON.stringify(out)}: ${JSON.stringify(r)}`);
    assert.equal(r.code, 'OWNERSHIP_BROWSER_FAILED');
  }
});

test('hub-entry: a run that never became usable is a fail HUB_NEVER_USABLE and names it', async () => {
  const runs = [usableRun('warm'), { ...usableRun('cold'), usable: false, usableMs: null }];
  const r = await run(ctx('hub-entry'), { changed: CHANGED, playwright: READY, exec: fakeExec(0, report(runs)) });
  assert.equal(r.status, 'fail', JSON.stringify(r));
  assert.equal(r.code, 'HUB_NEVER_USABLE');
  assert.equal(r.detail.runs, 'cold');
});

test('hub-entry: every run usable is a pass MEASURED with its metrics (it measures; it does not grade the time)', async () => {
  const slow = { ...usableRun('cold start'), usableMs: 25_000 };
  const r = await run(ctx('hub-entry'), { changed: CHANGED, playwright: READY, exec: fakeExec(0, report([usableRun('warm'), slow])) });
  assert.equal(r.status, 'pass', JSON.stringify(r));
  assert.equal(r.code, 'MEASURED');
  assert.equal(r.metrics.warm_usableMs, 900);
  assert.equal(r.metrics.cold_start_usableMs, 25_000, 'a slow but usable run still passes');
  assert.equal(r.metrics.warm_longTaskMs, 120);
  assert.equal(r.metrics.warm_longestTaskMs, 60);
  assert.equal(r.metrics.wallets, 7);
  assert.equal(r.metrics.jobRecordMB, 12);
});

test('hub-entry: no readable report is a fail, and exit 2 (Playwright missing) is not-run', async () => {
  const bad = await run(ctx('hub-entry'), { changed: CHANGED, playwright: READY, exec: fakeExec(1, 'it crashed', 'boom') });
  assert.equal(bad.status, 'fail', JSON.stringify(bad));
  assert.equal(bad.code, 'HUB_ENTRY_MEASURE_FAILED');
  const missing = await run(ctx('hub-entry'), { changed: CHANGED, playwright: READY, exec: fakeExec(2, '', 'playwright is not installed') });
  assert.equal(missing.status, 'not-run', JSON.stringify(missing));
  assert.equal(missing.code, 'PLAYWRIGHT_MISSING');
});

test('an unknown or missing `browser` is a fail and runs nothing', async () => {
  for (const which of ['nope', undefined]) {
    const r = await run(ctx(which), { changed: () => { throw new Error('must not look at git'); }, playwright: () => { throw new Error('must not install'); }, exec: noExec });
    assert.equal(r.status, 'fail', String(which));
    assert.equal(r.code, 'NO_BROWSER_CHECK_NAMED');
  }
});

test('browserChanged: a git that fails answers changed: true (an unknown diff runs the check)', () => {
  const r = browserChanged(ROOT, 'ownership', {}, () => ({ status: 128, stdout: '', stderr: 'fatal: bad revision' }));
  assert.equal(r.changed, true);
  assert.deepEqual(r.files, []);
  assert.match(r.base, /unreadable/);
});

test('browserChanged: a readable diff is changed only when it names files, and asks git about this check\'s own paths', () => {
  let asked;
  const git = (stdout) => (args) => { asked = args; return { status: 0, stdout, stderr: '' }; };
  const none = browserChanged(ROOT, 'hub-entry', {}, git(''));
  assert.equal(none.changed, false);
  const some = browserChanged(ROOT, 'hub-entry', {}, git('scripts/hub-entry-measure.mjs\n'));
  assert.equal(some.changed, true);
  assert.deepEqual(some.files, ['scripts/hub-entry-measure.mjs']);
  assert.deepEqual(asked.slice(asked.indexOf('--') + 1), BROWSER_PATHS['hub-entry']);
});

test('the probe list has both browser steps in the sandbox-ci stage, pointing at this module', () => {
  const list = JSON.parse(readFileSync(new URL('../probe-list.json', import.meta.url), 'utf8'));
  for (const [id, browser] of [['ci-browser-ownership', 'ownership'], ['ci-browser-hub-entry', 'hub-entry']]) {
    assert.ok(list.stages['sandbox-ci'].includes(id), `${id} is in the sandbox-ci stage`);
    const step = list.probes[id];
    assert.ok(step, `${id} is a step`);
    assert.equal(step.module, 'scripts/probe/probes/ci-browser.mjs');
    assert.equal(step.browser, browser);
  }
});
